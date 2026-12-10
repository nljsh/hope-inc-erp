# S4-TST-06: Sales, SalesDetails, and Payments Delete Rules Tests
- **Linked Artifact:** `db/sprint4/s4-dba-05-verify-delete-rules-sales-details-payments.sql`
- **TC-01:** Attempting to delete a sales header with recorded payments is blocked cleanly.
- **TC-02:** Deleting a sales line item recalculates header totals and logs an audit entry.
- **TC-03:** Zero orphaned `SalesDetails` or `Payments` rows remain after valid delete operations.
