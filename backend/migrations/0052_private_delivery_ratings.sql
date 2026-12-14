-- QA: additive private reciprocal ratings only; no existing order or rating changes.
CREATE TABLE IF NOT EXISTS dv_delivery_rating_pilot (
  id INTEGER PRIMARY KEY CHECK(id=1),
  starts_at INTEGER NOT NULL DEFAULT (unixepoch())
);
INSERT OR IGNORE INTO dv_delivery_rating_pilot(id) VALUES(1);
CREATE TABLE IF NOT EXISTS dv_delivery_ratings_private (
  order_id TEXT NOT NULL REFERENCES online_orders(id),
  role TEXT NOT NULL CHECK(role IN ('customer','courier')),
  rater_id TEXT NOT NULL REFERENCES users(id),
  stars INTEGER CHECK(stars IS NULL OR (typeof(stars)='integer' AND stars BETWEEN 1 AND 5)),
  note TEXT NOT NULL DEFAULT '' CHECK(length(note)<=300),
  created_at INTEGER NOT NULL DEFAULT (unixepoch()),
  PRIMARY KEY(order_id,role),
  CHECK(stars IS NOT NULL OR note='')
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS dv_rating_delivered_events ON online_order_events(order_id,created_at)
 WHERE event_kind='status' AND to_status='Entregado';
