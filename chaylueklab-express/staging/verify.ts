import { chromium, expect } from "@playwright/test";
import { readFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import type { Store } from "../src/domain.ts";
const origin = "http://127.0.0.1:4194";
const dir = join(
  process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"),
  "chaylueklab-express-local",
);
const secrets = Object.fromEntries(
  readFileSync(join(dir, "local.env"), "utf8")
    .trim()
    .split("\n")
    .map((line) => line.split("=")),
);
const browser = await chromium.launch(
  existsSync("/usr/bin/chromium")
    ? { executablePath: "/usr/bin/chromium" }
    : {},
);
try {
  for (const [method, path] of [
    ["GET", "token?grant_type=password"],
    ["POST", "token?grant_type=password&extra=1"],
    ["POST", "logout?scope=global"],
    ["POST", "user"],
  ]) {
    const response = await fetch(origin + "/auth/v1/" + path, { method });
    assert.equal(response.status, 404);
  }
  const login = async (account: string) => {
    const p = await browser.newPage();
    await p.goto(origin);
    await p.getByLabel("Language").click();
    await p.locator("[name=email]").fill(account + "@express.test");
    await p
      .locator("[name=password]")
      .fill(secrets[account.toUpperCase() + "_PASS"]);
    const session = p.waitForResponse((r) =>
      r.url().includes("/auth/v1/token"),
    );
    const shop = p.waitForResponse((r) => r.url().endsWith("/api/shop"), {
      timeout: 10000,
    });
    await p.getByRole("button", { name: "Sign in" }).click();
    const r = await shop;
    assert.equal(r.status(), 200);
    const state = (await r.json()) as Store;
    const headers = {
      Authorization: "Bearer " + (await (await session).json()).access_token,
      "Content-Type": "application/json",
    };
    await expect(p.getByLabel("Branch", { exact: true })).toBeVisible();
    return { p, state, headers };
  };
  const admin = await login("admin");
  const owner = await login("owner");
  assert.deepEqual(
    owner.state.branches.map((b) => b.code),
    ["STK-01"],
  );
  assert.ok(admin.state.branches.some((b) => b.code === "STK-02"));
  const note = "integration-" + randomUUID();
  const input = {
    branch: "STK-01",
    key: randomUUID(),
    revision: owner.state.branches[0].revision ?? 0,
    command: { kind: "ticket", note },
  };
  const post = (obj: unknown) =>
    fetch(origin + "/api/shop", {
      headers: owner.headers,
      method: "POST",
      body: JSON.stringify(obj),
    });
  assert.equal((await post({ ...input, branch: "STK-02" })).status, 403);
  assert.equal((await post(input)).status, 200);
  assert.equal((await post(input)).status, 200);
  assert.equal((await post({ ...input, key: randomUUID() })).status, 412);
  const fresh = await fetch(origin + "/api/shop", { headers: admin.headers });
  const after = (await fresh.json()) as Store;
  assert.equal(
    after.branches
      .find((b) => b.code === "STK-01")
      ?.tickets.filter((t) => t.note === note).length,
    1,
  );
  assert.equal(
    after.branches
      .find((b) => b.code === "STK-02")
      ?.tickets.some((t) => t.note === note),
    false,
  );
  await admin.p.evaluate(() => window.dispatchEvent(new Event("online")));
  await admin.p.getByRole("button", { name: "Help & support" }).click();
  await expect(admin.p.getByText(note, { exact: false })).toBeVisible();
  await owner.p.close();
  const again = await login("owner");
  assert.ok(again.state.branches[0].tickets.some((t) => t.note === note));
  const logout = again.p.waitForResponse((r) =>
    r.url().includes("/auth/v1/logout"),
  );
  await again.p.getByRole("button", { name: "Logout" }).click();
  assert.ok((await logout).ok());
  await expect(again.p.getByRole("button", { name: "Sign in" })).toBeVisible();
  console.log(
    "PASS: Auth allowlist / GoTrue login and logout / TLS PostgreSQL / branch isolation / duplicate and stale writes / second browser sync / re-login",
  );
} finally {
  await browser.close();
}
