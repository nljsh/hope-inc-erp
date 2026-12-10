# S4-TST-05: HopeDB Audit Log Triggers and Viewer Filter Tests
- **Linked Artifacts:** `database/HopeDB_audit.sql`, `s4-dba-04-audit-log-query-with-filters.sql`
- **TC-01:** INSERT, UPDATE, and DELETE actions generate corresponding entries in the audit log.
- **TC-02:** Filtering by table name, action type, and date range returns exact matching audit rows.
- **TC-03:** Audit log entries are read-only in the UI and cannot be altered by users.
