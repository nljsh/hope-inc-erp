# S3-TST-06: Child Record Delete Protection Test Cases
- **Linked Artifacts:** `s3_dba_04_child_record_delete_checks.sql`, `s3_dba_04_verify.sql`
- **TC-01:** Deleting a department with active employees or job history is blocked cleanly.
- **TC-02:** Deleting an employee referenced in sales or user records displays referential warning.
- **TC-03:** Deleting an unused department with zero child records succeeds cleanly.
