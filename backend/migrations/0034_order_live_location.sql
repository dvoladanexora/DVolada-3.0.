-- Latest position only; a null position is a brief stop marker, not location history.
CREATE TABLE order_live_locations (
 order_id TEXT PRIMARY KEY NOT NULL REFERENCES online_orders(id) ON DELETE CASCADE,
 courier_id TEXT NOT NULL REFERENCES courier_profiles(user_id),
 latitude REAL CHECK(latitude BETWEEN -90 AND 90),
 longitude REAL CHECK(longitude BETWEEN -180 AND 180),
 accuracy REAL CHECK(accuracy BETWEEN 0 AND 5000),
 captured_at INTEGER NOT NULL CHECK(captured_at>0),
 updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
 CHECK((latitude IS NOT NULL AND longitude IS NOT NULL AND accuracy IS NOT NULL) OR
       (latitude IS NULL AND longitude IS NULL AND accuracy IS NULL))
);
CREATE INDEX idx_order_live_locations_expiry ON order_live_locations(updated_at);
CREATE TRIGGER trg_order_live_location_clear
 AFTER UPDATE OF courier_id,courier_response,status,delivery_method ON online_orders
 WHEN OLD.courier_id IS NOT NEW.courier_id
   OR OLD.courier_response IS NOT NEW.courier_response
   OR NEW.status NOT IN ('En camino','En ubicación') OR NEW.delivery_method<>'delivery'
 BEGIN
  DELETE FROM order_live_locations WHERE order_id=NEW.id;
 END;
