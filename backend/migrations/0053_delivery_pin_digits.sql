ALTER TABLE online_orders ADD COLUMN delivery_pin_digits INTEGER NOT NULL DEFAULT 6 CHECK(delivery_pin_digits IN (4,6));
