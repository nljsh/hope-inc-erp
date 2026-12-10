# S2-TST-03: Price History As-Of-Date Test Cases
- **Linked Artifacts:** `db/queries/s2_dba_02_price_as_of_date.sql`, `db/verify/s2_dba_02_verify.sql`
- **TC-01:** Querying price before a price update returns the historical effective price.
- **TC-02:** Querying price on the exact effective date applies the new unit price.
- **TC-03:** Adding multiple price revisions preserves full chronological price history.
