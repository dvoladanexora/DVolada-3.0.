-- Optional description; current menu items keep their titles and prices.
ALTER TABLE products ADD COLUMN description TEXT NOT NULL DEFAULT '' CHECK(length(description)<=220);
