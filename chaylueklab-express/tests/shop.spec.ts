import { test, expect } from "@playwright/test";
import { seed, demoUser } from "../src/demo";
import { apply } from "../src/domain";

test("shop with stub Auth and API: two clients, stale writes, access expiry", async ({
  browser,
}) => {
  let store = seed(),
    expired = false;
  const a = await browser.newPage(),
    b = await browser.newPage();
  const open = "Open shift";
  try {
    for (const p of [a, b]) {
      await p.route("https://auth.invalid/**", (route) =>
        route.fulfill({
          json: {
            access_token: "fixture",
            token_type: "bearer",
            refresh_token: "test",
            expires_in: 3600,
            user: {
              id: demoUser,
              email: "shop@example.invalid",
              app_metadata: {},
              user_metadata: {},
            },
          },
        }),
      );
      await p.route("**/api/shop", (route) => {
        const req = route.request();
        if (expired || req.headers().authorization !== "Bearer fixture")
          return route.fulfill({ status: 401 });
        if (req.method() === "POST") {
          const input = req.postDataJSON();
          if (input.revision !== (store.branches[0].revision ?? 0))
            return route.fulfill({ status: 412 });
          store = apply(store, input, demoUser);
        }
        return route.fulfill({ json: store });
      });
      await p.goto("http://127.0.0.1:4175/");
      await p.getByLabel("Language").click();
      await p.locator("[name=email]").fill("shop@example.invalid");
      await p.locator("[name=password]").fill("test-password");
      await p.getByRole("button", { name: "Sign in" }).click();
      await p.getByRole("button", { name: "Cash & shifts" }).click();
      await expect(p.getByRole("button", { name: open })).toBeVisible();
    }
    await a.getByRole("button", { name: open }).click();
    await expect(a.getByRole("button", { name: "Close shift" })).toBeVisible();
    await b.getByRole("button", { name: open }).click();
    await expect(b.getByRole("alert")).toContainText(
      "Updated on another device",
    );
    expect(store.branches[0].revision).toBe(1);
    await a.locator("[name=cash]").fill("0");
    await a.getByRole("button", { name: "Close shift" }).click();
    await expect(a.getByRole("button", { name: open })).toBeVisible();
    await b.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(b.getByRole("button", { name: open })).toBeVisible();
    expired = true;
    await b.evaluate(() => window.dispatchEvent(new Event("online")));
    await expect(b.getByRole("button", { name: "Sign in" })).toBeVisible();
    expect(
      await b.evaluate(() => localStorage.getItem("chaylueklab.demo.v1")),
    ).toBeNull();
  } finally {
    await a.close();
    await b.close();
  }
});
