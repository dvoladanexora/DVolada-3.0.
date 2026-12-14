-- Additive; keeps all existing delivery addresses and immutable order destinations.
ALTER TABLE online_orders ADD COLUMN delivery_latitude REAL CHECK(delivery_latitude BETWEEN -90 AND 90);
ALTER TABLE online_orders ADD COLUMN delivery_longitude REAL CHECK(delivery_longitude BETWEEN -180 AND 180);
CREATE TABLE customer_destinations (
 id TEXT PRIMARY KEY NOT NULL,
 customer_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 label TEXT COLLATE NOCASE NOT NULL CHECK(length(label) BETWEEN 1 AND 40),
 reference TEXT NOT NULL DEFAULT '' CHECK(length(reference)<=300),
 latitude REAL NOT NULL CHECK(latitude BETWEEN -90 AND 90),
 longitude REAL NOT NULL CHECK(longitude BETWEEN -180 AND 180),
 UNIQUE(customer_id,label)
);
