# S3-TST-04: Job Timeline Component and Unique EffDate Tests
- **Linked Artifacts:** `S3-UIX-03-job-timeline-component.md`, `s3_dba_02_jobhistory_unique_effdate.sql`
- **TC-01:** Adding a promotion with a new effective date appends to the timeline in descending order.
- **TC-02:** Submitting a second job history entry for the same `EmpNo` and `EffDate` is blocked by unique constraint.
- **TC-03:** Employee with a single job entry renders timeline cleanly without layout breaks.
