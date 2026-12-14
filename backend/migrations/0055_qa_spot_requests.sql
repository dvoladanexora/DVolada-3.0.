CREATE TABLE IF NOT EXISTS dv_spot_requests (
 id TEXT PRIMARY KEY,
 requester TEXT NOT NULL,
 business TEXT NOT NULL,
 business_key TEXT NOT NULL,
 phone TEXT NOT NULL,
 city TEXT NOT NULL DEFAULT '',
 placement TEXT NOT NULL CHECK(placement IN ('advice','carousel','compact','all')),
 note TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','accepted','declined')),
 decided_at INTEGER,
 decided_by TEXT REFERENCES users(id) ON DELETE SET NULL
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS dv_spot_requests_inbox ON dv_spot_requests(status,created_at DESC,id DESC);
CREATE INDEX IF NOT EXISTS dv_spot_requests_dedupe ON dv_spot_requests(phone,business_key,created_at DESC);