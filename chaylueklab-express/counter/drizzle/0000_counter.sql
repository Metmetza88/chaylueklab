CREATE TABLE IF NOT EXISTS express_snapshot (
  owner TEXT NOT NULL,
  part INTEGER NOT NULL,
  revision INTEGER NOT NULL,
  payload TEXT NOT NULL,
  PRIMARY KEY (owner,part)
) WITHOUT ROWID;
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS express_operations (
  owner TEXT NOT NULL,
  seq INTEGER NOT NULL,
  operation TEXT NOT NULL,
  fingerprint TEXT NOT NULL,
  PRIMARY KEY (owner,seq),
  UNIQUE (owner,operation)
) WITHOUT ROWID;
