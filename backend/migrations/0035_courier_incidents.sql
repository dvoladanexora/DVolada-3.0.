CREATE TABLE IF NOT EXISTS courier_order_incidents (
 id TEXT PRIMARY KEY,
 order_id TEXT NOT NULL REFERENCES online_orders(id),
 courier_id TEXT NOT NULL REFERENCES users(id),
 reason TEXT NOT NULL CHECK(reason IN ('address_not_found','customer_unresponsive','order_problem')),
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','resolved')),
 opened_at INTEGER NOT NULL DEFAULT (unixepoch()),
 resolved_at INTEGER,
 resolved_by TEXT REFERENCES users(id),
 resolution TEXT,
 UNIQUE(order_id,courier_id,reason)
);
CREATE INDEX IF NOT EXISTS idx_courier_incident_queue ON courier_order_incidents(status, opened_at DESC, id);
