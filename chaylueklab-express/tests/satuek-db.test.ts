import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { matrix } from "./satuek-matrix.ts";

test("Satuek / PGlite with PR 65 schema", async (t) => {
  assert.ok(!process.env.DATABASE_URL && !process.env.VERCEL);
  const previous = process.env.NODE_ENV;
  assert.ok(!previous || previous === "test");
  const pg = new PGlite();
  process.env.NODE_ENV = "test";
  try {
    for (const name of ["001", "satuek-preview"])
      await pg.exec(readFileSync("db/" + name + ".sql", "utf8"));
    await matrix(
      t,
      async (sql, args) =>
        (await pg.query<Record<string, unknown>>(sql, args)).rows,
      (fn) =>
        pg.transaction(async (trx) =>
          fn(
            async (sql, args) =>
              (await trx.query<Record<string, unknown>>(sql, args)).rows,
          ),
        ),
    );
  } finally {
    if (previous === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = previous;
    await pg.close();
  }
});
