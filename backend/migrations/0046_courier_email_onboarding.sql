-- Public requests have no user/session until a Control-approved invitation is redeemed.
CREATE TABLE courier_email_applications (
 id TEXT PRIMARY KEY,
 email TEXT NOT NULL UNIQUE CHECK(length(email) BETWEEN 5 AND 254 AND email=lower(email)),
 display_name TEXT NOT NULL CHECK(length(display_name) BETWEEN 2 AND 80),
 phone_e164 TEXT NOT NULL CHECK(phone_e164 GLOB '+504[0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]'),
 transport TEXT NOT NULL CHECK(transport IN ('moto','bicicleta','auto','otro')),
 zone TEXT NOT NULL CHECK(length(zone) BETWEEN 2 AND 120),
 status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','approved','active','rejected')),
 invitation_hash TEXT CHECK(invitation_hash IS NULL OR length(invitation_hash)=64),
 invitation_expires_at INTEGER,
 password_hash TEXT,
 revision INTEGER NOT NULL DEFAULT 1,
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 CHECK((status='approved')=(invitation_hash IS NOT NULL AND invitation_expires_at IS NOT NULL)),
 CHECK((status='active')=(password_hash IS NOT NULL))
);
CREATE INDEX idx_courier_email_application_queue ON courier_email_applications(status,created_at DESC,id DESC);
