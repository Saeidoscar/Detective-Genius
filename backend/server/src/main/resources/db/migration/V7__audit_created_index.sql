-- ONL-7: the audit trail gets a retention window, and the sweep deletes by age.
--
-- Both existing indexes lead with another column (`(account_id, created_at desc)` and
-- `(event_type, created_at desc)`), so neither can serve `WHERE created_at < ?` on its own: the
-- sweep would read every row of every account once a minute. This one index is what makes the
-- retention task cheap on a server that is nobody's full-time job.
CREATE INDEX audit_events_created_idx ON audit_events (created_at);
