# S4-TST-02: Sales Entry and Line Item Total Test Cases
- **Linked Artifacts:** `S4-UIX-01-sales-entry-line-items.md`, `s4-dba-01-query-sales-totals-line-amounts.sql`
- **TC-01:** Adding multiple product lines computes `Quantity * UnitPrice` and order grand total accurately.
- **TC-02:** Editing quantity or removing a line item updates total immediately before save.
- **TC-03:** Submitting an order with zero line items or `Quantity <= 0` is rejected.
