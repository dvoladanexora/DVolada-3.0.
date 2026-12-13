CREATE TABLE control_native_tickets (
 id TEXT PRIMARY KEY,
 user_id TEXT NOT NULL REFERENCES users(id),
 code_hash TEXT NOT NULL UNIQUE CHECK(length(code_hash)=64),
 expires_at INTEGER NOT NULL,
 used_at INTEGER,
 created_at INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX idx_control_native_tickets_user ON control_native_tickets(user_id,expires_at);
CREATE INDEX idx_control_native_tickets_expiry ON control_native_tickets(expires_at);
