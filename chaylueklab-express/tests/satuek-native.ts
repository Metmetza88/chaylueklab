// Optional local test: NODE_ENV=test node --import tsx --test tests/satuek-native.ts
// Requires PostgreSQL 17 initdb and pg_ctl on PATH. Never connects to an existing server.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:net";
import { randomBytes } from "node:crypto";
import {
  writeFileSync,
  appendFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { test } from "node:test";
import postgres from "postgres";
import type { FixtureSession } from "../server/satuek-express.ts";
import { matrix } from "./satuek-matrix.ts";

test("Satuek / native PostgreSQL, loopback only, concurrent sessions", async (t) => {
  assert.equal(process.env.NODE_ENV, "test");
  assert.ok(!process.env.DATABASE_URL && !process.env.VERCEL);
  const port = await new Promise<number>((resolve, reject) => {
    const socket = createServer();
    socket.on("error", reject);
    socket.listen(0, "127.0.0.1", () => {
      const addr = socket.address();
      assert.ok(addr && typeof addr === "object");
      socket.close(() => resolve(addr.port));
    });
  });
  const password = randomBytes(32).toString("hex");
  const root = mkdtempSync("/tmp/satuek-test-");
  const dir = root + "/pg";
  const pg = (cmd: string, args: string[]) =>
    execFileSync(cmd, args, {
      env: { PATH: process.env.PATH, LANG: "C", HOME: root },
      stdio: ["ignore", "pipe", "pipe"],
      encoding: "utf8",
    });
  let started = false;
  try {
    writeFileSync(root + "/pw", password + "\n", { mode: 0o600 });
    pg("initdb", [
      "-D",
      dir,
      "-U",
      "postgres",
      "-E",
      "UTF8",
      "--locale=C",
      "--auth=scram-sha-256",
      "--pwfile=" + root + "/pw",
    ]);
    appendFileSync(
      dir + "/postgresql.conf",
      "\nlisten_addresses = '127.0.0.1'\nunix_socket_directories = ''\nport = " +
        port +
        "\n",
    );
    try {
      pg("pg_ctl", ["-D", dir, "-l", root + "/postgres.log", "-w", "start"]);
    } catch (error) {
      t.diagnostic(readFileSync(root + "/postgres.log", "utf8"));
      throw error;
    }
    started = true;
    const options = {
      host: "127.0.0.1",
      port,
      password,
      database: "postgres",
      ssl: false as const,
      prepare: false,
      connect_timeout: 5,
    };
    const setup = postgres({ ...options, user: "postgres", max: 1 });
    const client = postgres({ ...options, user: "scan_runner", max: 6 });
    try {
      const [info] =
        await setup`select version() as v, current_setting('data_directory') as dir, inet_server_addr() as host`;
      assert.equal(info.dir, dir);
      assert.equal(info.host, "127.0.0.1");
      t.diagnostic(String(info.v));
      for (const name of ["001", "satuek-preview"])
        await setup.unsafe(readFileSync("db/" + name + ".sql", "utf8"));
      await setup.unsafe(
        "create role scan_runner login noinherit nosuperuser nobypassrls password '" +
          password +
          "'; grant express_runtime to scan_runner",
      );
      const tx: FixtureSession["tx"] = async (fn) =>
        (await client.begin(async (trx) =>
          fn(async (sql, args = []) => Array.from(await trx.unsafe(sql, args))),
        )) as Awaited<ReturnType<typeof fn>>;
      await matrix(
        t,
        async (sql, args = []) => Array.from(await setup.unsafe(sql, args)),
        tx,
        true,
      );
    } finally {
      await Promise.all([
        client.end({ timeout: 3 }),
        setup.end({ timeout: 3 }),
      ]);
    }
  } finally {
    if (started) pg("pg_ctl", ["-D", dir, "-m", "fast", "-w", "stop"]);
    rmSync(root, { recursive: true, force: true });
  }
});
