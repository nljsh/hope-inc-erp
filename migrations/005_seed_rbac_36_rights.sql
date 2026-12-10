INSERT INTO public.role (role_code, role_name, description, is_deleted, stamp)
VALUES
  ('superadmin', 'Super Admin', 'Full system access, approves users, manages admins and last-superadmin guard', FALSE, 'seed'),
  ('admin', 'Admin', 'Manages operators/users and assigns per-action module rights', FALSE, 'seed'),
  ('user', 'Standard User', 'Access governed by assigned per-action module rights', FALSE, 'seed')
ON CONFLICT (role_code) DO NOTHING;

INSERT INTO public.module (module_code, module_name, is_deleted, stamp)
VALUES
  ('customers', 'Customer', FALSE, 'seed'),
  ('products', 'Product', FALSE, 'seed'),
  ('employees', 'Human Resources', FALSE, 'seed'),
  ('sales', 'Sales', FALSE, 'seed'),
  ('reports', 'Reports', FALSE, 'seed')
ON CONFLICT (module_code) DO NOTHING;

INSERT INTO public.rights_catalogue (right_code, module_code, action_name, description, is_deleted, stamp)
VALUES
  ('customers.view', 'customers', 'view', 'View customer records', FALSE, 'seed'),
  ('customers.add', 'customers', 'add', 'Create customer records', FALSE, 'seed'),
  ('customers.edit', 'customers', 'edit', 'Edit customer records', FALSE, 'seed'),
  ('customers.delete', 'customers', 'delete', 'Soft-delete customer records', FALSE, 'seed'),
  ('customers.restore', 'customers', 'restore', 'Restore deleted customer records', FALSE, 'seed'),
  ('customers.search', 'customers', 'search', 'Search and filter customers', FALSE, 'seed'),
  ('customers.export', 'customers', 'export', 'Export customer records', FALSE, 'seed'),

  ('products.view', 'products', 'view', 'View product catalog', FALSE, 'seed'),
  ('products.add', 'products', 'add', 'Create product records', FALSE, 'seed'),
  ('products.edit', 'products', 'edit', 'Edit product records', FALSE, 'seed'),
  ('products.delete', 'products', 'delete', 'Soft-delete product records', FALSE, 'seed'),
  ('products.restore', 'products', 'restore', 'Restore deleted product records', FALSE, 'seed'),
  ('prices.view', 'products', 'prices.view', 'View product price history', FALSE, 'seed'),
  ('prices.add', 'products', 'prices.add', 'Add price history entry', FALSE, 'seed'),
  ('prices.edit', 'products', 'prices.edit', 'Edit price history entry', FALSE, 'seed'),
  ('prices.delete', 'products', 'prices.delete', 'Delete price history entry', FALSE, 'seed'),

  ('employees.view', 'employees', 'view', 'View employee directory', FALSE, 'seed'),
  ('employees.add', 'employees', 'add', 'Create employee records', FALSE, 'seed'),
  ('employees.edit', 'employees', 'edit', 'Edit employee records', FALSE, 'seed'),
  ('employees.delete', 'employees', 'delete', 'Soft-delete employee records', FALSE, 'seed'),
  ('employees.restore', 'employees', 'restore', 'Restore deleted employee records', FALSE, 'seed'),
  ('hr.view_job_history', 'employees', 'view_job_history', 'View employee job history and salaries', FALSE, 'seed'),
  ('hr.manage_departments', 'employees', 'manage_departments', 'Manage departments', FALSE, 'seed'),
  ('hr.manage_jobs', 'employees', 'manage_jobs', 'Manage job titles', FALSE, 'seed'),

  ('sales.view', 'sales', 'view', 'View sales transactions', FALSE, 'seed'),
  ('sales.add', 'sales', 'add', 'Create sales transactions', FALSE, 'seed'),
  ('sales.edit', 'sales', 'edit', 'Edit sales line items', FALSE, 'seed'),
  ('sales.delete', 'sales', 'delete', 'Soft-delete sales transactions', FALSE, 'seed'),
  ('sales.restore', 'sales', 'restore', 'Restore sales transactions', FALSE, 'seed'),
  ('sales.payment', 'sales', 'payment', 'Record payments and view balances', FALSE, 'seed'),

  ('reports.product_master', 'reports', 'product_master', 'Run Product Master List report', FALSE, 'seed'),
  ('reports.active_employees', 'reports', 'active_employees', 'Run Active Employees report', FALSE, 'seed'),
  ('reports.all_employees', 'reports', 'all_employees', 'Run All Employees report', FALSE, 'seed'),
  ('reports.employee_job_history', 'reports', 'employee_job_history', 'Run Employee Job History report', FALSE, 'seed'),
  ('reports.top_customers_products_sales', 'reports', 'top_customers_products_sales', 'Run Top Customers, Products, and Sales reports', FALSE, 'seed'),
  ('reports.export_print', 'reports', 'export_print', 'Export CSV or Print/Save PDF reports', FALSE, 'seed')
ON CONFLICT (right_code) DO NOTHING;

INSERT INTO public.app_user (email, full_name, password_hash, must_set_password, role_code, status, blocked, stamp)
VALUES
  ('member1@hope-erp.local', 'Team Member 1', NULL, TRUE, 'superadmin', 'active', FALSE, 'seed'),
  ('member2@hope-erp.local', 'Team Member 2', NULL, TRUE, 'superadmin', 'active', FALSE, 'seed')
ON CONFLICT (email) DO NOTHING;
