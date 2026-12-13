-- Separate staff login credentials. Existing customer/passkey records are not migrated.
CREATE TABLE restaurant_email_credentials (
 email TEXT PRIMARY KEY COLLATE NOCASE CHECK(email=lower(trim(email)) AND length(email) BETWEEN 5 AND 254),
 user_id TEXT NOT NULL UNIQUE REFERENCES users(id),
 restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
 password_hash TEXT,
 invitation_hash TEXT,
 invitation_expires_at INTEGER,
 updated_at INTEGER NOT NULL DEFAULT(unixepoch()),
 FOREIGN KEY (restaurant_id,user_id) REFERENCES restaurant_memberships(restaurant_id,user_id),
 CONSTRAINT restaurant_email_valid_invitation CHECK(
  (password_hash IS NOT NULL AND invitation_hash IS NULL AND invitation_expires_at IS NULL)
  OR (password_hash IS NULL AND invitation_hash IS NOT NULL AND length(invitation_hash)=64 AND invitation_expires_at IS NOT NULL)
 )
);
