# S4-UIX-02: Wireframes — Payment & Balance Screens (Sprint 4)

- **Task ID:** `S4-UIX-02`
- **Sprint:** Sprint 4
- **Role:** UI/UX Designer
- **Related Scope:** Sales Payment Recording, Transaction Balance & Customer Balance Views (`S4-DEV-03`, `S4-DEV-06`, `S4-DBA-04`)

---

## 1. Executive Summary

The Payment & Balance screens extend the `.workspace-shell` layout (`dashboard.html` / `index.html`) so users and administrators can record official receipts (`OR No.`), inspect paid vs. remaining balances per sales transaction, and monitor active/inactive payment records without altering historical `SALESDETAIL` line items.

---

## 2. Screen & Component Specifications

| Screen / Area                         | Layout & Controls                                                                                                                                                       | Rules & States                                                                                                                                                                      |
| :------------------------------------ | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Sales Table Action Trigger**        | Adds a `Payments` action button alongside `Details`, `Edit`, and `Delete` on active sales rows.                                                                         | Hidden or disabled on soft-deleted sales rows; displays current paid/balance status clearly.                                                                                        |
| **Transaction Balance Summary Strip** | Three summary cards inside the Payment modal: **Sale Total**, **Total Paid**, and **Remaining Balance**.                                                                | **Sale Total** sums active line items (`quantity * unit price` as of `salesDate`); **Total Paid** sums active `PAYMENT` entries; **Remaining Balance** = `Sale Total - Total Paid`. |
| **Record Payment Form**               | Inputs for **OR No.** (`VARCHAR(8)` / unique receipt code), **Payment Date** (`YYYY-MM-DD`), and **Amount** (`DECIMAL(10,2)`), plus a **Record Payment** submit button. | Blocks blank fields, non-positive amounts, duplicate `OR No.` values, or amounts exceeding the remaining balance.                                                                   |
| **Payment History Table**             | Columns: **OR No.**, **Payment Date**, **Amount**, **Status** _(Admin/Superadmin)_, **Stamp** _(Admin/Superadmin)_, and **Actions** (`Void` / `Restore`).               | Soft-deleted (`isDeleted = true`) payments are excluded from active totals and shaded in soft-delete tint for Admin/Superadmin.                                                     |

---

## 3. Sign-Off Checklist (Sprint 4 UI/UX Acceptance)

- [x] **Sale Total, Total Paid, and Remaining Balance** formulas and labels defined
- [x] **Record Payment** validation rules (positive amount, unique `OR No.`, no overpayment) documented
- [x] **Soft-delete / Restore** visibility and audit stamp behavior aligned with role permissions
