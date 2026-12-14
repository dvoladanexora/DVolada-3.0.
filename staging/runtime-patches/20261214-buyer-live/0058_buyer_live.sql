-- Temporary, opt-in buyer location; policy separated from courier tracking.
CREATE TABLE IF NOT EXISTS order_buyer_live (
 order_id TEXT PRIMARY KEY,
 customer_id TEXT NOT NULL,
 restaurant_id TEXT NOT NULL,
 courier_id TEXT NOT NULL,
 owner_session_id TEXT NOT NULL,
 consent_id TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 latitude REAL, longitude REAL, accuracy INTEGER,
 captured_at INTEGER, updated_at INTEGER,
 FOREIGN KEY(order_id) REFERENCES online_orders(id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS buyer_live_expiry ON order_buyer_live(expires_at);
-- Updating a terminal status, handing off to another rider or undoing acceptance
-- clears previous consent. Matching the snapshot in every read/write is a second guard.
CREATE TRIGGER IF NOT EXISTS buyer_live_revoke_on_order_change
AFTER UPDATE OF status,courier_id,courier_response ON online_orders
WHEN OLD.courier_id IS NOT NEW.courier_id OR NEW.courier_response IS NOT 'accepted'
 OR NEW.status NOT IN ('Aceptado','Preparando','Listo','Recogido','En camino','En ubicación')
BEGIN
 DELETE FROM order_buyer_live WHERE order_id=NEW.id;
END;
CREATE TRIGGER IF NOT EXISTS buyer_live_revoke_on_session_logout
AFTER UPDATE OF revoked_at ON auth_sessions
WHEN NEW.revoked_at IS NOT NULL AND OLD.revoked_at IS NULL
BEGIN
 DELETE FROM order_buyer_live WHERE owner_session_id=NEW.id;
END;
CREATE INDEX IF NOT EXISTS buyer_live_session ON order_buyer_live(owner_session_id);
