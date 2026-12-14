CREATE TABLE IF NOT EXISTS control_report_push_enrollments (
 session_id TEXT PRIMARY KEY REFERENCES auth_sessions(id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS control_report_push_outbox (
 report_id TEXT PRIMARY KEY REFERENCES app_failure_reports(id) ON DELETE CASCADE,
 available_at INTEGER NOT NULL DEFAULT (unixepoch()),
 attempts INTEGER NOT NULL DEFAULT 0,
 finished_at INTEGER,
 outcome TEXT CHECK(outcome IN ('sent','skipped','failed'))
);
CREATE INDEX IF NOT EXISTS control_report_push_pending
 ON control_report_push_outbox(available_at,report_id) WHERE finished_at IS NULL;
CREATE TRIGGER IF NOT EXISTS queue_control_report_push
 AFTER INSERT ON app_failure_reports WHEN EXISTS(
  SELECT 1 FROM control_report_push_enrollments p
  JOIN auth_sessions s ON s.id=p.session_id
  WHERE s.revoked_at IS NULL AND s.expires_at>unixepoch()
 )
 BEGIN
  INSERT INTO control_report_push_outbox(report_id) VALUES(NEW.id);
 END;
