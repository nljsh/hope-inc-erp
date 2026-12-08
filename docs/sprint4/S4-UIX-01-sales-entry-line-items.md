# S4-UIX-01: Wireframes — Sales Entry & Line Items

## 1. Sales Management List Screen (`dashboard.html` / `index.html`)

- **Header & Toolbar:**
  - Left: Module Title (`Sales Management`)
  - Right (Admin/Superadmin): Segmented Filter Tabs (`Active`, `Inactive`, `All`), Search Input (`Search sales...` by `transNo`, `custNo`, `empNo`), and `+ New Sale` button (shown only if `sales.add` is granted)
- **Table Columns:**
  - `Trans No` (Primary Key, auto-numbered `T-001`, `T-002`, ...)
  - `Sales Date` (`YYYY-MM-DD`)
  - `Customer` (`custNo — custName`)
  - `Employee` (`empNo — firstName lastName`)
  - `Total` (Calculated sum of active `SALESDETAIL` line items; `$0.00` when soft-deleted)
  - `Status` _(Admin/Superadmin only)_: `Active` (green pill) / `Inactive` (red pill)
  - `Stamp` _(Admin/Superadmin only)_: `CREATED / EDITED / DELETED / RESTORED <user> <timestamp>`
  - `Actions`: `Details` | `Payments` | `Edit` | `Delete` (or `Restore` on soft-deleted rows for Admin/Superadmin)

## 2. New / Edit Sale Header Modal

- **Fields:**
  1. `Transaction No.`: Auto-generated read-only text (`T-005` on Add; locked on Edit)
  2. `Sales Date`: Date input (`YYYY-MM-DD`, defaults to current date)
  3. `Customer`: Dropdown of active `CUSTOMER` records (`custNo — custName`)
  4. `Employee`: Dropdown of active `EMPLOYEE` records (`empNo — firstName lastName`)
- **Actions:** `Save Sale` (primary) | `Cancel` (secondary)

## 3. Sale Details (Line Items) Modal

- **Header:** `Sale Details — <transNo>` + subtitle `<salesDate> · <custNo> — <custName>`
- **Toolbar:** Admin status filter (`Active` | `Inactive` | `All`) + `+ Add Line` button (disabled if parent sale is soft-deleted or user lacks `sales.detailAdd`)
- **Table Columns:** `Product` (`prodCode — description`) | `Qty` | `Unit Price` | `Line Total` | _(Admin: `Status`, `Stamp`)_ | `Actions` (`Edit`, `Delete`, `Restore`)
- **Footer:** Right-aligned bold `Total: $XXX.XX`
- **Add/Edit Line Sub-Modal:**
  - `Transaction No.` (read-only)
  - `Product` dropdown (active `PRODUCT` records)
  - `Quantity` numeric input (`min="1"`, `step="1"`)
  - Live Price Helper Text: _"Unit price as of sale date (<salesDate>): $XX.XX"_ (resolved from `PRICEHIST` where `effDate <= salesDate`)
