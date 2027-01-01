// Only process small pilot archives. Authenticate the entire input before any restore.
const {
  createCipheriv,
  createDecipheriv,
  randomBytes,
} = require("node:crypto");
const key = Buffer.from(process.env.ARCHIVE_KEY || "", "hex");
const magic = Buffer.from("CLBACK01");
const seal = Buffer.from("EXPRESS-PG-DUMP-OK");
async function main() {
  if (key.length !== 32) throw Error("Backup key unavailable");
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 256 * 1024 * 1024)
      throw Error("Use managed backup for dumps over 256 MiB");
    chunks.push(chunk);
  }
  const data = Buffer.concat(chunks);
  if (process.argv[2] === "encrypt") {
    if (
      !data.subarray(0, 5).equals(Buffer.from("PGDMP")) ||
      !data.subarray(-seal.length).equals(seal)
    )
      throw Error("Incomplete backup");
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", key, iv);
    const encrypted = Buffer.concat([
      cipher.update(data.subarray(0, -seal.length)),
      cipher.final(),
    ]);
    process.stdout.write(
      Buffer.concat([magic, iv, cipher.getAuthTag(), encrypted]),
    );
  } else if (process.argv[2] === "unlock") {
    if (!data.subarray(0, 8).equals(magic)) throw Error("Invalid backup");
    const decipher = createDecipheriv("aes-256-gcm", key, data.subarray(8, 20));
    decipher.setAuthTag(data.subarray(20, 36));
    process.stdout.write(
      Buffer.concat([decipher.update(data.subarray(36)), decipher.final()]),
    );
  } else throw Error("Unknown backup operation");
}
main().catch(() => {
  console.error(
    "Backup failed. Check archive size, database health and matching key.",
  );
  process.exitCode = 1;
});
