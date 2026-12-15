-- Additive QA capability. No historical orders are backfilled.
CREATE TABLE IF NOT EXISTS courier_broadcasts(
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 order_id TEXT NOT NULL UNIQUE REFERENCES online_orders(id),
 actor_id TEXT NOT NULL REFERENCES users(id),
 expected_version INTEGER NOT NULL,
 request_key TEXT NOT NULL,
 request_hash TEXT NOT NULL,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 UNIQUE(actor_id,request_key)
);
CREATE TABLE IF NOT EXISTS courier_broadcast_recipients(
 broadcast_id INTEGER NOT NULL REFERENCES courier_broadcasts(id),
 courier_id TEXT NOT NULL REFERENCES users(id),
 batch_no INTEGER NOT NULL,
 PRIMARY KEY(broadcast_id,courier_id)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_courier_broadcast_batch_members ON courier_broadcast_recipients(broadcast_id,batch_no,courier_id);
CREATE TABLE IF NOT EXISTS courier_broadcast_outbox(
 broadcast_id INTEGER NOT NULL REFERENCES courier_broadcasts(id),
 batch_no INTEGER NOT NULL,
 available_at INTEGER NOT NULL DEFAULT (unixepoch()),
 expires_at INTEGER NOT NULL,
 attempts INTEGER NOT NULL DEFAULT 0,
 finished_at INTEGER,
 outcome TEXT CHECK(outcome IN ('sent','skipped','failed')),
 PRIMARY KEY(broadcast_id,batch_no)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS idx_courier_broadcast_pending ON courier_broadcast_outbox(available_at,broadcast_id,batch_no)
 WHERE finished_at IS NULL;
CREATE TRIGGER IF NOT EXISTS trg_courier_broadcast_snapshot AFTER INSERT ON courier_broadcasts
BEGIN
 INSERT INTO courier_broadcast_recipients(broadcast_id,courier_id,batch_no)
 SELECT NEW.id,c.user_id,(ROW_NUMBER() OVER (ORDER BY c.user_id)-1)/25
 FROM courier_profiles c JOIN users u ON u.id=c.user_id
 WHERE c.active=1 AND c.available=1 AND u.account_role='courier' AND u.status='active' AND u.admin_locked=0
 AND (SELECT COUNT(*) FROM online_orders w WHERE w.courier_id=c.user_id
      AND w.status NOT IN ('Entregado','Cancelado','Rechazado')
      AND (w.courier_response='accepted' OR (w.courier_response='offered' AND w.courier_offer_expires_at>unixepoch())))
      < min(c.max_active_orders,2)
 AND NOT EXISTS(SELECT 1 FROM courier_offer_responses h WHERE h.order_id=NEW.order_id
     AND h.courier_id=c.user_id AND h.action='reject' AND h.created_at>unixepoch()-900);
 INSERT INTO courier_broadcast_outbox(broadcast_id,batch_no,expires_at)
 SELECT DISTINCT NEW.id,batch_no,NEW.created_at+900 FROM courier_broadcast_recipients WHERE broadcast_id=NEW.id;
END;
