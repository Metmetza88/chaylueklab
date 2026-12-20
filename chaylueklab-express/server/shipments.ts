import { z } from "zod";
import { PDFDocument, rgb } from "pdf-lib";
import {
  authorizePrice,
  priceQuery,
  sandboxPrices,
  sampleShipment,
  thb,
} from "./shippop.ts";
import { run, type Query } from "./store.ts";
import { ensure, type Store } from "../src/domain.ts";
import type { SandboxJob } from "../src/carriers.ts";

const identifier = z
  .union([z.string(), z.number().int().positive()])
  .transform(String)
  .pipe(z.string().regex(/^[A-Za-z0-9_-]{1,100}$/));
const base = z.object({ branch: priceQuery.shape.branch, id: z.uuid() });
export const shipmentRequest = z.discriminatedUnion("action", [
  base.extend({
    action: z.literal("book"),
    code: z.string().regex(/^[A-Z]{2,8}$/),
    input: priceQuery,
    cost: z.number().int().nonnegative(),
  }),
  base.extend({ action: z.literal("confirm") }),
  base.extend({ action: z.literal("track") }),
  base.extend({ action: z.literal("label") }),
  base.extend({ action: z.literal("pickup"), time: z.string().optional() }),
]);
type Input = z.infer<typeof shipmentRequest>;
type Transaction = <T>(fn: (q: Query) => Promise<T>) => Promise<T>;
type Config = {
  key: string;
  email?: string;
  writes: boolean;
  send?: typeof fetch;
};

async function post(
  config: Config,
  path: "booking" | "confirm" | "tracking" | "label" | "calltopickup",
  fields: Record<string, unknown>,
) {
  const { key, send = fetch } = config;
  const form = new FormData();
  if (path === "confirm") {
    form.set("api_key", key);
    form.set("purchase_id", String(fields.purchase_id));
  }
  const result = await send("https://mkpservice.shippop.dev/" + path + "/", {
    method: "POST",
    redirect: "error",
    signal: AbortSignal.timeout(15000),
    headers: path === "confirm" ? {} : { "Content-Type": "application/json" },
    body:
      path === "confirm"
        ? form
        : JSON.stringify(
            path === "tracking" ? fields : { ...fields, api_key: key },
          ),
  });
  if (!result.ok) throw Error("Sandbox HTTP");
  const data = await result.json();
  if (data?.status !== true || JSON.stringify(data).includes(key))
    throw Error("Sandbox rejected");
  return data;
}

async function pdf(content: unknown) {
  const bytes = Buffer.from(z.string().max(6000000).parse(content), "base64");
  if (bytes.subarray(0, 5).toString() !== "%PDF-") throw Error("Invalid PDF");
  const out = await PDFDocument.create();
  const [source] = await out.embedPdf(bytes, [0]);
  const w = (100 * 72) / 25.4,
    h = (150 * 72) / 25.4;
  const page = out.addPage([w, h]);
  const scale = Math.min(w / source.width, (h - 17) / source.height);
  page.drawPage(source, {
    x: (w - source.width * scale) / 2,
    y: 0,
    xScale: scale,
    yScale: scale,
  });
  page.drawText("SANDBOX  /  TEST ONLY  -  DO NOT SHIP", {
    x: 34,
    y: h - 12,
    size: 10,
    color: rgb(0.8, 0, 0),
  });
  return Buffer.from(await out.save());
}

// Reserve in the same serialization order as POS writes. Never await the provider
// while holding the lock. An ambiguous write is not automatically retried.
export async function shipment(
  tx: Transaction,
  user: string,
  input: Input,
  config: Config,
) {
  const { branch, id, action } = input;
  const edit = async (fn?: (current?: SandboxJob) => SandboxJob) =>
    tx(async (q) => {
      if (fn) await q("select pg_advisory_xact_lock(7100351)");
      const state = (await run(q, user)) as Store;
      ensure(authorizePrice(state, user, branch).admin);
      const b = state.branches.find((x) => x.code === branch)!;
      const jobs = b.sandboxJobs ?? [];
      const current = jobs.find((x) => x.id === id);
      if (!fn) {
        ensure(current);
        return current;
      }
      const job = fn(current);
      if (!current) jobs.unshift(job);
      b.sandboxJobs = jobs;
      ensure(
        (
          await q(
            "update express.branches set data=$2::text::jsonb where code=$1 returning code",
            [branch, JSON.stringify(b)],
          )
        ).length === 1,
      );
      return job;
    });
  if (!config.key.trim()) throw Error("Disabled");
  if (action === "track" || action === "label") {
    const job = await edit();
    if (action === "label") {
      ensure(job.purchase && job.tracking);
      const label = await post(config, "label", {
        purchase_id: job.purchase,
        type: "pdf",
        size: "sticker4x6",
      });
      return pdf(label.pdf);
    }
    ensure(job.reference);
    const result = await post(config, "tracking", {
      tracking_code: job.reference,
    });
    ensure(
      result.tracking_code === job.reference &&
        result.courier_code === job.code,
    );
    return { status: identifier.parse(result.order_status) };
  }
  ensure(config.writes);
  let datetime: string | undefined;
  const reserved = await edit((current) => {
    if (input.action === "book") {
      ensure(
        !current &&
          input.branch === input.input.branch &&
          config.email &&
          z.email().safeParse(config.email).success,
        "Booking unavailable",
      );
      return {
        id,
        at: new Date().toISOString(),
        stage: "booking",
        code: input.code,
        cost: input.cost,
        cod: input.input.cod,
      };
    }
    ensure(current);
    if (input.action === "confirm") {
      ensure(
        current.stage === "booked" && current.purchase && current.reference,
        "Already processed",
      );
      current.stage = "confirming";
    } else {
      ensure(
        current.stage === "confirmed" &&
          current.tracking &&
          ["EMST", "FLE"].includes(current.code),
        "Pickup unavailable",
      );
      if (current.code === "EMST") {
        const time = z.iso
          .datetime({ local: true, precision: -1 })
          .parse(input.time);
        ensure(
          Date.parse(time + ":00+07:00") > Date.now(),
          "Invalid pickup time",
        );
        datetime = time.replace("T", " ") + ":00";
      }
      current.stage = "collecting";
    }
    return current;
  });
  const persist = (patch: Partial<SandboxJob>) =>
    edit((current) => {
      ensure(current && current.stage === reserved.stage, "State changed");
      return Object.assign(current, patch);
    });
  try {
    if (input.action === "book") {
      const quote = await sandboxPrices(input.input, config.key, config.send);
      if (!quote.some((r) => r.code === input.code && r.cost === input.cost))
        throw Error("Price changed");
      const result = await post(config, "booking", {
        email: config.email,
        force_confirm: 0,
        data: [{ ...sampleShipment(input.input), courier_code: input.code }],
      });
      const item = result.data?.[0];
      if (item?.status !== true || item.courier_code !== reserved.code)
        throw Error("Unverified booking");
      const cost =
        thb.parse(result.total_price) +
        thb.parse(result.total_cod_charge ?? 0) +
        thb.parse(result.total_cod_charge_vat ?? 0);
      return await persist({
        stage: "booked",
        purchase: identifier.parse(result.purchase_id),
        reference: identifier.parse(item.tracking_code),
        cost,
      });
    }
    if (input.action === "confirm") {
      const response = await post(config, "confirm", {
        purchase_id: reserved.purchase,
      });
      const item = response.result?.[0];
      if (
        item?.status !== true ||
        item.courier_code !== reserved.code ||
        item.tracking_code !== reserved.reference
      )
        throw Error("Unverified confirmation");
      return await persist({
        stage: "confirmed",
        tracking: identifier.parse(item.courier_tracking_code),
      });
    }
    const result = await post(config, "calltopickup", {
      tracking_code: reserved.tracking,
      num_of_parcel: 1,
      datetime_pickup: datetime,
    });
    if (result.data?.status === false) throw Error("Pickup rejected");
    return await persist({
      stage: "pickup",
      ticket: identifier.parse(result.courier_ticket_id),
      pickup: identifier.parse(result.courier_pickup_id),
    });
  } catch {
    await persist({ stage: "review" });
    throw Error("Unverified Sandbox response");
  }
}
