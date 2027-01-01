import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { PDFDocument } from "pdf-lib";
import { run, type Query } from "../server/store";
import { shipment, shipmentRequest } from "../server/shipments";

test("sandbox orders on PostgreSQL: reservation, ownership, confirm, tracking, PDF, pickup and ambiguous response", async () => {
  const pg = new PGlite();
  try {
    await pg.exec(readFileSync("db/001.sql", "utf8"));
    const admin = crypto.randomUUID(),
      owner = crypto.randomUUID();
    await pg.query(
      "insert into express.members values($1,'*','Super Admin'),($2,'BB','Owner')",
      [admin, owner],
    );
    const tx = <T>(fn: (q: Query) => Promise<T>) =>
      pg.transaction(async (t) =>
        fn(
          async (sql, args) =>
            (await t.query<Record<string, unknown>>(sql, args)).rows,
        ),
      );
    for (const code of ["AA", "BB"])
      await tx((q) =>
        run(q, admin, {
          key: crypto.randomUUID(),
          branch: code,
          command: {
            kind: "branch",
            code,
            name: "Local",
            plan: "Basic",
            until: "2099-01-01",
            contract: "",
            equipment: "",
            setup: 0,
          },
        }),
      );
    const route = {
      district: "สีลม",
      state: "บางรัก",
      province: "กรุงเทพมหานคร",
      postcode: "10500",
    };
    const id = crypto.randomUUID();
    const base = { branch: "AA", id };
    const book = {
      ...base,
      action: "book",
      code: "FLE",
      cost: 4200,
      input: {
        branch: "AA",
        weight: 1,
        width: 10,
        height: 10,
        length: 10,
        cod: 0,
        from: route,
        to: route,
      },
    };
    const source = await PDFDocument.create();
    source.addPage([288, 432]).drawText("TEST ONLY");
    const pdf = await source.saveAsBase64();
    let failed = false;
    const calls: string[] = [];
    const send: typeof fetch = async (url, options) => {
      const u = new URL(String(url));
      assert.equal(u.origin, "https://mkpservice.shippop.dev");
      assert.equal(options?.redirect, "error");
      calls.push(u.pathname);
      const item = {
        courier_code: "FLE",
        status: true,
        tracking_code: "UNIT-ONLY",
      };
      switch (u.pathname) {
        case "/pricelist/":
          return Response.json({
            status: true,
            data: [
              { FLE: { courier_code: "FLE", available: true, price: 42 } },
            ],
          });
        case "/booking/":
          return Response.json({
            status: true,
            total_price: 42,
            purchase_id: 9,
            data: [item],
          });
        case "/confirm/":
          assert.equal((options!.body as FormData).get("purchase_id"), "9");
          return Response.json({
            status: true,
            result: [
              {
                ...item,
                status: !failed,
                courier_tracking_code: "TEST-NOT-REAL",
              },
            ],
          });
        case "/tracking/":
          assert.deepEqual(JSON.parse(String(options?.body)), {
            tracking_code: "UNIT-ONLY",
          });
          return Response.json({ ...item, order_status: "booking" });
        case "/label/":
          return Response.json({ status: true, pdf });
        case "/calltopickup/":
          assert.equal(
            JSON.parse(String(options?.body)).tracking_code,
            "TEST-NOT-REAL",
          );
          return Response.json({
            status: true,
            courier_pickup_id: 55,
            courier_ticket_id: 56,
          });
        default:
          throw Error("Unexpected route");
      }
    };
    const exercise = (data: unknown, user: string = admin, writes = true) =>
      shipment(tx, user, shipmentRequest.parse(data), {
        key: "unit-credential",
        email: "fixture@example.invalid",
        send,
        writes,
      });
    await assert.rejects(exercise(book, owner));
    await assert.rejects(exercise(book, admin, false));
    assert.equal(calls.length, 0);
    await exercise(book);
    await assert.rejects(exercise(book));
    await assert.rejects(exercise({ ...base, action: "label" }));
    await exercise({ ...base, action: "confirm" });
    await assert.rejects(exercise({ ...base, action: "confirm" }));
    await assert.rejects(exercise({ ...base, action: "track" }, owner));
    await assert.rejects(
      exercise({ ...base, branch: "BB", action: "track" }, owner),
    );
    assert.deepEqual(await exercise({ ...base, action: "track" }), {
      status: "booking",
    });
    const label = await exercise({ ...base, action: "label" });
    assert.ok(Buffer.isBuffer(label));
    const page = (await PDFDocument.load(label)).getPage(0);
    assert.ok(Math.abs((page.getWidth() * 25.4) / 72 - 100) < 0.01);
    assert.ok(Math.abs((page.getHeight() * 25.4) / 72 - 150) < 0.01);
    await exercise({ ...base, action: "pickup" });
    await assert.rejects(exercise({ ...base, action: "pickup" }));
    assert.deepEqual(calls, [
      "/pricelist/",
      "/booking/",
      "/confirm/",
      "/tracking/",
      "/label/",
      "/calltopickup/",
    ]);
    const second = crypto.randomUUID();
    failed = true;
    await exercise({ ...book, id: second });
    await assert.rejects(exercise({ ...base, id: second, action: "confirm" }));
    const state = await tx((q) => run(q, admin));
    const [review, done] = state.branches[0].sandboxJobs!;
    assert.equal(done.stage, "pickup");
    assert.equal(review.stage, "review");
    assert.equal(review.tracking, undefined);
    assert.equal(state.branches[0].sales.length, 0);
  } finally {
    await pg.close();
  }
});
