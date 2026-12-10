# S2-TST-04: Validation Constraints and Boundary Edge Cases
- **Linked Artifacts:** `db/migrations/s2_dba_03_validation_constraints.sql`, `db/verify/s2_dba_03_verify.sql`
- **TC-01:** Negative or zero product price is rejected by UI and database constraint.
- **TC-02:** Blank required customer name or contact field blocks form submission.
- **TC-03:** Special characters (`'`, `&`, `-`) in customer names save safely without SQL errors.
