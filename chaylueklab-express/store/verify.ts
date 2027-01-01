import { chromium, expect, type Page } from "@playwright/test";
import { existsSync, readFileSync } from "node:fs";
import { randomUUID, createHash } from "node:crypto";
import assert from "node:assert/strict";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import type { Store } from "../src/domain.ts";
const origin = "http://127.0.0.1:4290";
const dir = process.env.EXPRESS_QA_DIR;
const project = process.env.COMPOSE_PROJECT_NAME ?? "express-pilot-qa";
assert.match(project, /^express-pilot-qa(-[0-9]+)?$/);
assert.ok(
  dir &&
    execFileSync(
      "docker",
      [
        "inspect",
        project + "-shop-1",
        "--format",
        '{{index .Config.Labels "com.docker.compose.project.working_dir"}}',
      ],
      { encoding: "utf8" },
    ).trim() === dir,
  "Only run against the disposable express-pilot-qa project",
);
const code = readFileSync(join(dir, "private/FIRST-LOGIN.txt"), "utf8").trim();
const password = (name: string) =>
  createHash("sha256")
    .update("qa:" + code + name)
    .digest("hex");
const browser = await chromium.launch(
  existsSync("/usr/bin/chromium")
    ? { executablePath: "/usr/bin/chromium" }
    : {},
);
const button = (p: Page, name: string) =>
  p.getByRole("button", { name, exact: true });
const post = (path: string, body: unknown, token = "") =>
  fetch(origin + path, {
    method: "POST",
    headers: {
      origin,
      authorization: "Bearer " + token,
      "content-type": "application/json",
    },
    body: JSON.stringify(body),
  });
try {
  const status = await (await fetch(origin + "/ready")).json();
  assert.equal((await post("/auth/v1/signup", {})).status, 404);
  assert.equal(
    (await post("/store/invite", { branch: "STK-01", role: "Staff" })).status,
    400,
  );
  const joinShop = async (name: string, token = "") => {
    const p = await browser.newPage({ viewport: { width: 1280, height: 900 } });
    p.setDefaultTimeout(7000);
    p.on("response", (r) => {
      if (r.status() >= 400)
        console.log("HTTP", r.status(), new URL(r.url()).pathname);
    });
    await p.goto(origin);
    if (name === "admin" && token) {
      await p.locator("[name=code]").waitFor();
      await p.screenshot({
        path: "test-results/store-setup.png",
        fullPage: true,
      });
    }
    await p.getByLabel("Language").click();
    if (token) {
      if (name !== "admin") await button(p, "Redeem code").click();
      await p.locator("[name=code]").fill(token);
    }
    await p.locator("[name=email]").fill(name + "@pilot.test");
    await p.locator("[name=password]").fill(password(name));
    const session = p.waitForResponse((r) =>
      r.url().includes("/auth/v1/token"),
    );
    const shop = p.waitForResponse((r) => r.url().endsWith("/api/shop"));
    await button(
      p,
      !token ? "Sign in" : name === "admin" ? "Create store" : "Join branch",
    ).click();
    const [login, data] = await Promise.all([session, shop]);
    assert.equal(data.status(), 200);
    const state: Store = await data.json();
    await expect(p.getByLabel("Branch", { exact: true })).toBeVisible();
    return { p, state, bearer: (await login.json()).access_token };
  };
  const admin = await joinShop("admin", status.installed ? "" : code);
  const a = admin.p;
  if (status.installed) {
    assert.ok(admin.state.branches[0].sales.some((x) => x.total === 5500));
    console.log("PASS prior receipt persists after restart");
  } else {
    assert.equal(admin.state.branches[0].sales.length, 0);
    await a.getByLabel("Language").click();
    await a.screenshot({
      path: "test-results/store-dashboard.png",
      fullPage: true,
    });
    await a.getByLabel("Language").click();
  }
  assert.equal(
    (
      await post("/store/enroll", {
        code,
        email: "other@pilot.test",
        password: password("other"),
        name: "Test",
        until: "2099-01-01",
      })
    ).status,
    400,
  );
  assert.equal(admin.state.branches[0].code, "STK-01");
  console.log("PASS owner setup, replay and registration protection");
  await button(a, "Branches").click();
  await button(a, "Create invitation").click();
  const invite = await a.locator(".invitation code").innerText();
  const staff = await joinShop("staff" + randomUUID().slice(0, 6), invite);
  assert.equal(staff.state.grants[0].role, "Staff");
  assert.equal(
    (
      await post("/store/enroll", {
        code: invite,
        email: "other@pilot.test",
        password: password("other"),
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await post(
        "/store/invite",
        { branch: "STK-01", role: "Owner" },
        staff.bearer,
      )
    ).status,
    400,
  );
  console.log(
    "PASS real GoTrue staff login, single use invitation and role checks",
  );
  const p = staff.p;
  await button(p, "New parcel").click();
  if (!staff.state.branches[0].shifts.some((s) => !s.end))
    await button(p, "Open shift").click();
  for (const [key, value] of Object.entries({
    sender: "Test",
    senderAddress: "QA",
    senderPhone: "0000000000",
    receiver: "Receiver",
    address: "QA",
    phone: "0000000000",
    weight: "2",
    width: "20",
    height: "3",
    length: "4",
    fee: "55",
    cost: "39",
    tender: "60",
  })) {
    await p
      .locator('input[name="' + key + '"]')
      .first()
      .fill(value);
  }
  await button(p, "Confirm sale").click();
  await expect(p.getByText("Saved • Change ฿5")).toBeVisible();
  const synced = a.waitForResponse((r) => r.url().endsWith("/api/shop"));
  await a.evaluate(() => window.dispatchEvent(new Event("online")));
  const next: Store = await (await synced).json();
  assert.equal(
    next.branches[0].sales.length,
    admin.state.branches[0].sales.length + 1,
  );
  assert.equal(next.branches[0].sales[0].total, 5500);
  await button(p, "Cash & shifts").click();
  await p.locator('input[name="cash"]').fill("55");
  await button(p, "Close shift").click();
  await expect(button(p, "Open shift")).toBeVisible();
  assert.equal(
    await p.evaluate(() => localStorage.getItem("chaylueklab.demo.v1")),
    null,
  );
  console.log(
    "PASS sale, two isolated browsers, sync, cash shift, no demo data",
  );
} finally {
  await browser.close();
}
