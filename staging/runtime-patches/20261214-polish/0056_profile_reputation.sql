-- Additive QA only. Previously private feedback is not published retroactively.
CREATE TABLE IF NOT EXISTS dv_profile_reputation_pilot (
 id INTEGER PRIMARY KEY CHECK(id=1), starts_at INTEGER NOT NULL DEFAULT (unixepoch())
);
INSERT OR IGNORE INTO dv_profile_reputation_pilot(id) VALUES(1);
CREATE TABLE IF NOT EXISTS dv_profile_reputation (
 order_id TEXT NOT NULL REFERENCES online_orders(id),
 subject_role TEXT NOT NULL CHECK(subject_role IN ('customer','courier','restaurant')),
 subject_id TEXT NOT NULL,
 reviewer_id TEXT NOT NULL REFERENCES users(id),
 stars INTEGER CHECK(stars IS NULL OR (typeof(stars)='integer' AND stars BETWEEN 1 AND 5)),
 note TEXT NOT NULL DEFAULT '' CHECK(length(note)<=300),
 created_at INTEGER NOT NULL DEFAULT (unixepoch()),
 PRIMARY KEY(order_id,subject_role),
 CHECK(stars IS NOT NULL OR note='')
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS dv_profile_reputation_subject
 ON dv_profile_reputation(subject_role,subject_id,created_at DESC,order_id,stars)
 WHERE stars IS NOT NULL;
CREATE TABLE IF NOT EXISTS dv_profile_reputation_totals (
 subject_role TEXT NOT NULL CHECK(subject_role IN ('customer','courier','restaurant')),
 subject_id TEXT NOT NULL,
 rating_count INTEGER NOT NULL CHECK(rating_count>=1),
 rating_sum INTEGER NOT NULL CHECK(rating_sum BETWEEN rating_count AND rating_count*5),
 PRIMARY KEY(subject_role,subject_id)
) WITHOUT ROWID;
CREATE TRIGGER IF NOT EXISTS dv_profile_reputation_add_total
 AFTER INSERT ON dv_profile_reputation WHEN NEW.stars IS NOT NULL
 BEGIN
  INSERT INTO dv_profile_reputation_totals(subject_role,subject_id,rating_count,rating_sum)
   VALUES(NEW.subject_role,NEW.subject_id,1,NEW.stars)
  ON CONFLICT(subject_role,subject_id) DO UPDATE SET
   rating_count=rating_count+1,rating_sum=rating_sum+excluded.rating_sum;
 END;
