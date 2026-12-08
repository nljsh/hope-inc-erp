# S4-UIX-03: Report Screens (7 Reports) & Audit-Viewer Design (Sprint 4)

- **Task ID:** `S4-UIX-03`
- **Sprint:** Sprint 4
- **Role:** UI/UX Designer
- **Related Scope:** Seven ERP Reports, Filter Controls, Print / Save as PDF, and Superadmin Audit Log Viewer (`S4-DEV-04`, `S4-DEV-05`, `S4-DEV-08`)

---

## 1. Executive Summary

This specification defines the layout, filter controls, print/PDF export behavior, and role-restricted access for the seven operational reports and the Superadmin-only `audit_log` viewer inside the `.workspace-shell` layout (`dashboard.html` / `index.html`).

---

## 2. Reports & Audit Viewer Specifications

| View / Report                   | Filters & Controls                                                                           | Key Columns & Behavior                                                                                                                                |
| :------------------------------ | :------------------------------------------------------------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Top Customers**               | `From` date, `To` date, `Top N` selector                                                     | Ranks customers by active sales revenue within the selected date range; gated by report permission.                                                   |
| **Product Master List**         | Search / category filter                                                                     | Displays active products (`prodCode`, `description`, `unit`) and current effective unit price from `PRICEHIST`.                                       |
| **Top Products**                | `From` date, `To` date, `Top N` selector                                                     | Ranks products by quantity sold and/or line revenue across active sales within the date range.                                                        |
| **Active Employees**            | Search / department filter                                                                   | Lists employees where `sepDate` is empty/null (`empNo`, name, gender, hire date, current role/department).                                            |
| **All Employees**               | Status filter (`All`, `Active`, `Separated`)                                                 | Displays both active and separated employees with clear status badges and `sepDate` when applicable.                                                  |
| **Employee Job History**        | `Employee` selector dropdown                                                                 | Displays chronological job/department history (`effDate`, `jobCode`, `deptCode`, salary/stamp) for the chosen employee.                               |
| **Top Sales**                   | `From` date, `To` date, `Top N` selector                                                     | Lists highest-value active sales transactions (`transNo`, `salesDate`, `customer`, `employee`, `total`).                                              |
| **Print & Save as PDF**         | `Print` and `Save as PDF` action buttons                                                     | `@media print` hides sidebar, topbar, filter controls, and action buttons for clean paper/PDF output.                                                 |
| **Superadmin Audit Log Viewer** | `Table` filter (`ALL`, `CUSTOMER`, `PRODUCT`, `EMPLOYEE`, `SALES`, `PAYMENT`) + search input | Visible only to `superadmin`; shows `table_name`, `action` (`ADD`, `EDIT`, `DELETE`, `RESTORE`), `record_key`, summary, `action_by`, and `action_at`. |

---

## 3. Sign-Off Checklist (Sprint 4 UI/UX Acceptance)

- [x] All **7 reports** and their filter parameters mapped
- [x] **Print / Save as PDF** print-stylesheet behavior specified
- [x] **Audit Log Viewer** restricted to `superadmin` with table and keyword filtering
