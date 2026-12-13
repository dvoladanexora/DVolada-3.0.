CREATE TABLE app_failure_reports (
 id TEXT PRIMARY KEY,
 reporter_id TEXT NOT NULL REFERENCES users(id),
 app_role TEXT NOT NULL CHECK(app_role IN ('customer','restaurant','courier')),
 restaurant_id TEXT REFERENCES restaurants(id),
 category TEXT NOT NULL CHECK(category IN ('login','orders','payments','chat','location','notifications','performance','other')),
 detail TEXT NOT NULL DEFAULT '',
 app_version TEXT NOT NULL DEFAULT '',
 request_key TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'open' CHECK(status IN ('open','review','resolved')),
 version INTEGER NOT NULL DEFAULT 1,
 opened_at INTEGER NOT NULL DEFAULT (unixepoch()),
 updated_at INTEGER NOT NULL DEFAULT (unixepoch()),
 resolution TEXT,
 resolved_by TEXT REFERENCES users(id),
 UNIQUE(reporter_id,request_key)
);
CREATE INDEX idx_app_reports_queue ON app_failure_reports(status,opened_at DESC,id DESC);
CREATE INDEX idx_app_reports_reporter ON app_failure_reports(reporter_id,opened_at DESC);
