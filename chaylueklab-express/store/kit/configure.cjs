// Executed by the pinned Node container, with no network.
const fs = require("node:fs"),
  { randomBytes } = require("node:crypto");
fs.mkdirSync("/private/quotes", {recursive:true, mode:0o755});
const destination = "/private/store.env";
if (!fs.existsSync(destination)) {
  const entries = [
    "PG_ROOT",
    "PG_APP",
    "PG_AUTH",
    "AUTH_SIGNING",
    "ACTIVATION",
    "ARCHIVE_KEY",
  ];
  const config =
    entries
      .map((name) => name + "=" + randomBytes(32).toString("hex"))
      .join("\n") + "\n";
  fs.writeFileSync(destination, config, { flag: "wx", mode: 0o600 });
  fs.writeFileSync(
    "/private/FIRST-LOGIN.txt",
    config.match(/ACTIVATION=(.*)/)[1] + "\n",
    { flag: "wx", mode: 0o600 },
  );
}
