CREATE TABLE service_access (
  id TEXT PRIMARY KEY NOT NULL,
  service_id TEXT NOT NULL,
  holder TEXT NOT NULL,
  role TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('active', 'removed', 'unverified')),
  reviewed_on TEXT NOT NULL,
  next_review_on TEXT NOT NULL,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  version INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE service_access_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  access_id TEXT NOT NULL,
  service_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  changed_at TEXT NOT NULL,
  action TEXT NOT NULL,
  before_json TEXT,
  after_json TEXT NOT NULL
);

CREATE INDEX service_access_service_id ON service_access(service_id);
CREATE INDEX service_access_audit_id ON service_access_audit(id DESC);

CREATE TRIGGER service_access_insert_audit AFTER INSERT ON service_access
BEGIN
  INSERT INTO service_access_audit (access_id, service_id, actor, changed_at, action, before_json, after_json)
  VALUES (NEW.id, NEW.service_id, NEW.updated_by, NEW.updated_at, 'created', NULL,
    json_object('holder', NEW.holder, 'role', NEW.role, 'status', NEW.status,
      'reviewed_on', NEW.reviewed_on, 'next_review_on', NEW.next_review_on));
END;

CREATE TRIGGER service_access_update_audit AFTER UPDATE ON service_access
BEGIN
  INSERT INTO service_access_audit (access_id, service_id, actor, changed_at, action, before_json, after_json)
  VALUES (NEW.id, NEW.service_id, NEW.updated_by, NEW.updated_at, 'updated',
    json_object('holder', OLD.holder, 'role', OLD.role, 'status', OLD.status,
      'reviewed_on', OLD.reviewed_on, 'next_review_on', OLD.next_review_on),
    json_object('holder', NEW.holder, 'role', NEW.role, 'status', NEW.status,
      'reviewed_on', NEW.reviewed_on, 'next_review_on', NEW.next_review_on));
END;
