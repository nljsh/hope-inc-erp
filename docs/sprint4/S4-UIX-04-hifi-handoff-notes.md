# S4-UIX-04: Hi-Fi Mockups & Developer Handoff Notes (Sprint 4)

- **Task ID:** `S4-UIX-04`
- **Sprint:** Sprint 4
- **Role:** UI/UX Designer
- **Related Scope:** Sprint 4 Hi-Fi Visual Standards & Frontend/Backend Handoff (`S4-DEV-01` – `S4-DEV-08`)

---

## 1. Executive Summary

These handoff notes document the visual design tokens, status badge treatments, and functional UI/data rules required to keep Sprint 4 screens visually consistent and aligned with relational database constraints.

---

## 2. Visual Tokens & Handoff Specifications

| Area / Token                   | Specification                                                                                                                                                     | Handoff Note for Developers                                                                                         |
| :----------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------------------------------------------------------------ |
| **Typography & Shell**         | `'Inter', system-ui, sans-serif` inside `.workspace-shell` with dark sidebar (`#0f172a`) and light canvas (`#f8fafc`).                                            | Keep modal headers, table spacing, and button hierarchies uniform across Sales, Payments, Reports, and Audit views. |
| **Status & Action Badges**     | Active / `ADD` (`#dcfce7` / `#166534`), `EDIT` (`#dbeafe` / `#1e40af`), `RESTORE` / Pending (`#fef3c7` / `#92400e`), Inactive / `DELETE` (`#fee2e2` / `#991b1b`). | Apply soft-deleted row styling (`.deleted-row`) consistently when `isDeleted === true`.                             |
| **Computed Totals & Balances** | Derive line totals from `quantity * unitPrice` (as of `salesDate`), sale totals from active line items, and balance from `saleTotal - paidTotal`.                 | Do not persist stale calculated totals or balances as source-of-truth overrides without recalculation.              |
| **Role & Permission Parity**   | Hide `Status` filter tabs, `Status` column, `Stamp` column, and `Restore` buttons for standard `user` accounts; gate actions via permissions.                     | Enforce matching role and permission checks in both UI rendering and API/data handlers.                             |

---

## 3. Sign-Off Checklist (Sprint 4 UI/UX Acceptance)

- [x] Visual tokens and status/action badge colors documented
- [x] Dynamic total/balance and `PRICEHIST` effective-date rules clarified
- [x] Role-based visibility and permission-gating rules handed off
