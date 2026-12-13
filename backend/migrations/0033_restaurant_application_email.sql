-- Preserve legacy requests; lock one normalized email to a single application going forward.
CREATE TABLE restaurant_application_email_claims (
  email TEXT PRIMARY KEY COLLATE NOCASE,
  application_id TEXT NOT NULL UNIQUE REFERENCES restaurant_applications(id)
);
INSERT OR IGNORE INTO restaurant_application_email_claims(email,application_id)
 SELECT lower(trim(email)),id FROM restaurant_applications WHERE length(trim(email))>0
 ORDER BY CASE status WHEN 'approved' THEN 0 WHEN 'pending' THEN 1 ELSE 2 END, created_at,id;

CREATE TRIGGER restaurant_application_email_once
BEFORE INSERT ON restaurant_applications
WHEN EXISTS (SELECT 1 FROM restaurant_application_email_claims WHERE email=lower(trim(NEW.email)))
 OR EXISTS (SELECT 1 FROM restaurant_email_credentials WHERE email=lower(trim(NEW.email)))
BEGIN SELECT RAISE(IGNORE); END;

CREATE TRIGGER restaurant_application_email_claim
AFTER INSERT ON restaurant_applications
BEGIN
  INSERT INTO restaurant_application_email_claims(email,application_id) VALUES(lower(trim(NEW.email)),NEW.id);
END;

CREATE TABLE restaurant_application_activation_map (
  application_id TEXT NOT NULL PRIMARY KEY REFERENCES restaurant_applications(id),
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id),
  issued_at INTEGER NOT NULL DEFAULT(unixepoch())
);
