import { getSupabaseClient } from '../../config/supabaseClient.js';

const MODULE_CONFIG = {
  overview: {
    title: 'Executive <em>Overview.</em>',
    panel: 'Active Audit Stream',
    tag: 'AUDIT_LOG',
    desc: 'Recent entries from public.audit_log (append-only soft-delete and change trail).',
    source: 'audit_log',
    columns: ['audit_id', 'table_name', 'action', 'record_key', 'action_by', 'action_at'],
  },
  customers: {
    title: 'Customer <em>Lifecycles.</em>',
    panel: 'Customer Registry & Lifecycle Actions',
    tag: 'CUSTOMER',
    desc: 'Manage customer records with search, payment-term filter, create/edit form, and soft delete/restore.',
    source: 'customer',
    columns: ['custno', 'custname', 'address', 'payterm', 'is_deleted', 'stamp'],
  },
  products: {
    title: 'Product <em>Catalog.</em>',
    panel: 'Inventory, Current Prices & Price History',
    tag: 'PRODUCT_CATALOG',
    desc: 'Manage SKUs, view current unit price, inspect or add price history by effective date, and soft-delete or restore products.',
    source: 'product',
    columns: ['prodcode', 'description', 'unit', 'current_price', 'is_deleted', 'stamp'],
  },
  employees: {
    title: 'Employee <em>Registries.</em>',
    panel: 'Personnel, Dates & Lifecycle Actions',
    tag: 'EMPLOYEE',
    desc: 'Manage personnel records, search/filter by gender or status, add/edit employees, and soft-delete or restore records.',
    source: 'employee',
    columns: ['empno', 'lastname', 'firstname', 'gender', 'birthdate', 'hiredate', 'sepdate', 'is_deleted', 'stamp'],
  },
  sales: {
    title: 'Sales <em>Ledgers.</em>',
    panel: 'Transaction Headers, Line Items & Totals',
    tag: 'SALES_LEDGER',
    desc: 'Create sales transactions with line items, compute PHP totals from effective price history, inspect details, and soft-delete or restore sales.',
    source: 'sales',
    columns: ['transno', 'salesdate', 'custno', 'empno', 'is_deleted', 'stamp'],
  },
  reports: {
    title: 'Operational <em>Reports.</em>',
    panel: 'Audit & Operational Reporting Ledger',
    tag: 'REPORTS',
    desc: 'Filter audit log entries by table or action and export CSV reports.',
    source: 'audit_log',
    columns: ['audit_id', 'table_name', 'action', 'record_key', 'action_by', 'action_at'],
  },
  users: {
    title: 'User <em>Management.</em>',
    panel: 'Operators, Approvals & Module Rights',
    tag: 'USER_MANAGEMENT',
    desc: 'Manage operators, approve pending accounts, designate admins, block/unblock users, and assign per-action rights.',
    source: null,
    columns: [],
  },
};

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function normalizeRole(role) {
  return String(role || 'user').trim().toLowerCase();
}

function canViewStampForRole(role) {
  return normalizeRole(role) === 'superadmin';
}

function formatPhp(amount) {
  if (amount === null || amount === undefined || amount === '' || Number.isNaN(Number(amount))) {
    return '—';
  }
  return new Intl.NumberFormat('en-PH', {
    style: 'currency',
    currency: 'PHP',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number(amount));
}

function todayIsoDate() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function showToast(message, variant = 'success') {
  let toast = document.getElementById('hope-session-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'hope-session-toast';
    toast.setAttribute('role', 'status');
    toast.setAttribute('aria-live', 'polite');
    toast.style.cssText =
      'position:fixed;right:20px;bottom:20px;z-index:100000;max-width:420px;padding:12px 16px;border-radius:8px;font-size:13px;font-weight:500;box-shadow:0 12px 28px rgba(0,0,0,0.45);display:none;';
    document.body.appendChild(toast);
  }

  if (variant === 'error') {
    toast.style.background = '#7f1d1d';
    toast.style.color = '#fef2f2';
    toast.style.border = '1px solid #ef4444';
  } else {
    toast.style.background = '#064e3b';
    toast.style.color = '#ecfdf5';
    toast.style.border = '1px solid #10b981';
  }

  toast.textContent = message;
  toast.style.display = 'block';

  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => {
    toast.style.display = 'none';
  }, 4200);
}

function renderTable(container, rows, columns, role = 'user') {
  if (!container) return;
  const visibleColumns = canViewStampForRole(role)
    ? columns
    : (columns || []).filter((col) => String(col).toLowerCase() !== 'stamp');

  if (!rows || rows.length === 0) {
    container.innerHTML = '<p class="ledger-empty-copy">No records returned for this view yet.</p>';
    return;
  }

  const ths = visibleColumns
    .map(
      (col) =>
        `<th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">${escapeHtml(col)}</th>`
    )
    .join('');

  const trs = rows
    .slice(0, 25)
    .map((row) => {
      const tds = visibleColumns
        .map(
          (col) =>
            `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row[col])}</td>`
        )
        .join('');
      return `<tr>${tds}</tr>`;
    })
    .join('');

  container.innerHTML = `
    <table style="width:100%;border-collapse:collapse;">
      <thead><tr>${ths}</tr></thead>
      <tbody>${trs}</tbody>
    </table>
  `;
}

async function fetchCount(client, table) {
  if (!client) return '--';
  const { count, error } = await client.from(table).select('*', { count: 'exact', head: true });
  if (error) return '0';
  return count ?? 0;
}

document.addEventListener('DOMContentLoaded', async () => {
  const operatorBadge = document.getElementById('operator-badge');
  const signoutBtn = document.getElementById('signout-btn');
  const sidebarNav = document.querySelector('.sidebar-nav');
  const moduleTitle = document.getElementById('module-title');
  const panelHeading = document.getElementById('panel-heading');
  const panelTag = document.getElementById('panel-tag');
  const panelDescription = document.getElementById('panel-description');
  const tableContainer = document.getElementById('data-table-container');

  const supabaseClient = await getSupabaseClient();

  let activeEmail = null;
  if (supabaseClient) {
    const { data } = await supabaseClient.auth.getSession();
    activeEmail = data?.session?.user?.email || null;
  }

  if (!activeEmail) {
    window.location.href = '../../index.html';
    return;
  }

  let permState = {
    role: 'user',
    rights: [],
    allowedModules: ['overview'],
    canManageUsers: false,
    canApproveUsers: false,
    canAssignRights: false,
  };

  try {
    const res = await fetch('/api/admin/session-permissions', {
      headers: { 'x-actor-email': activeEmail },
    });
    if (res.ok) {
      permState = await res.json();
    }
  } catch (_) {}

  const currentRole = normalizeRole(permState.role);
  const userRightsSet = new Set((permState.rights || []).map((r) => String(r).trim().toLowerCase()));

  function hasModuleRight(modulePrefixes, action) {
    if (currentRole === 'superadmin' || currentRole === 'admin') return true;
    if (!userRightsSet.size) return true;
    const prefixes = Array.isArray(modulePrefixes) ? modulePrefixes : [modulePrefixes];
    return prefixes.some(
      (prefix) =>
        userRightsSet.has(`${prefix}.${action}`) || userRightsSet.has(`${prefix}.*`)
    );
  }

  const hasCustomerRight = (action) => hasModuleRight(['customers', 'customer'], action);
  const hasProductRight = (action) => hasModuleRight(['products', 'product'], action);
  const hasPriceRight = (action) => hasModuleRight(['prices', 'price', 'products', 'product'], action);
  const hasEmployeeRight = (action) => hasModuleRight(['employees', 'employee', 'hr'], action);
  const hasSalesRight = (action) => hasModuleRight(['sales', 'sale'], action);

  window.currentUser = {
    email: activeEmail,
    role: currentRole,
    role_code: currentRole,
    rights: permState.rights || [],
    allowedModules: permState.allowedModules || ['overview'],
  };
  try {
    sessionStorage.setItem('role_code', currentRole);
  } catch (_) {}
  window.dispatchEvent(new CustomEvent('hope:session-ready', { detail: window.currentUser }));

  if (operatorBadge) {
    operatorBadge.textContent = `${activeEmail.toUpperCase()} · ${currentRole.toUpperCase()}`;
  }

  if (sidebarNav) {
    if (permState.allowedModules.includes('reports') && !sidebarNav.querySelector('[data-module="reports"]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sidebar-link';
      btn.dataset.module = 'reports';
      btn.textContent = 'Reports Ledger';
      sidebarNav.appendChild(btn);
    }
    if (permState.canManageUsers && !sidebarNav.querySelector('[data-module="users"]')) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sidebar-link';
      btn.dataset.module = 'users';
      btn.textContent = 'User Management';
      sidebarNav.appendChild(btn);
    }
  }

  const allNavButtons = Array.from(document.querySelectorAll('.sidebar-link'));
  allNavButtons.forEach((btn) => {
    const mod = btn.dataset.module;
    if (mod === 'users') {
      btn.style.display = permState.canManageUsers ? '' : 'none';
    } else if (mod && mod !== 'overview') {
      btn.style.display = permState.allowedModules.includes(mod) ? '' : 'none';
    }
  });

  const kpiTileByModule = {
    customers: document.getElementById('kpi-customers')?.closest('.kpi-card'),
    products: document.getElementById('kpi-products')?.closest('.kpi-card'),
    employees: document.getElementById('kpi-employees')?.closest('.kpi-card'),
    sales: document.getElementById('kpi-sales')?.closest('.kpi-card'),
  };
  Object.entries(kpiTileByModule).forEach(([mod, card]) => {
    if (card) card.style.display = permState.allowedModules.includes(mod) ? '' : 'none';
  });

  async function refreshAllKpis() {
    const [custCount, prodCount, empCount, salesCount] = await Promise.all([
      fetchCount(supabaseClient, 'customer_active'),
      fetchCount(supabaseClient, 'product_active'),
      fetchCount(supabaseClient, 'employee_active'),
      fetchCount(supabaseClient, 'sales'),
    ]);

    const kpiMap = {
      'kpi-customers': custCount,
      'kpi-products': prodCount,
      'kpi-employees': empCount,
      'kpi-sales': salesCount,
    };
    Object.entries(kpiMap).forEach(([id, val]) => {
      const el = document.getElementById(id);
      if (el) el.textContent = String(val);
    });
  }

  // ---------------- CUSTOMER MODULE ----------------
  let customerState = {
    search: '',
    payterm: 'ALL',
    lifecycle: 'active',
    lastNotice: '',
  };

  function openCustomerFormModal(existingCustomer = null) {
    const isEdit = Boolean(existingCustomer && existingCustomer.custno);
    if (isEdit && !hasCustomerRight('edit')) return;
    if (!isEdit && !hasCustomerRight('add')) return;

    document.getElementById('customer-form-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'customer-form-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:520px;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    const currentPayterm = (existingCustomer?.payterm || 'COD').toUpperCase();

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">${isEdit ? 'Edit Customer' : 'Add Customer'}</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">Table: public.customer (custno, custname, address, payterm)</p>
        </div>
        <button type="button" id="cust-modal-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      <form id="cust-crud-form" style="display:grid;gap:0.8rem;">
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Customer No. (custno) *</label>
          <input type="text" id="cust-input-no" required maxlength="30" value="${escapeHtml(existingCustomer?.custno || '')}" ${isEdit ? 'readonly' : ''} placeholder="e.g. CUST-001" style="width:100%;box-sizing:border-box;padding:0.5rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;${isEdit ? 'opacity:0.7;' : ''}" />
        </div>
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Customer Name (custname) *</label>
          <input type="text" id="cust-input-name" required maxlength="150" value="${escapeHtml(existingCustomer?.custname || '')}" placeholder="e.g. Hope Trading Corp." style="width:100%;box-sizing:border-box;padding:0.5rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
        </div>
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Address (address)</label>
          <input type="text" id="cust-input-addr" maxlength="255" value="${escapeHtml(existingCustomer?.address || '')}" placeholder="e.g. Sta. Rosa, Laguna" style="width:100%;box-sizing:border-box;padding:0.5rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
        </div>
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Payment Term (payterm)</label>
          <select id="cust-input-term" style="width:100%;box-sizing:border-box;padding:0.5rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;">
            <option value="COD" ${currentPayterm === 'COD' ? 'selected' : ''}>COD</option>
            <option value="30D" ${currentPayterm === '30D' ? 'selected' : ''}>30D</option>
            <option value="45D" ${currentPayterm === '45D' ? 'selected' : ''}>45D</option>
          </select>
        </div>
        <div id="cust-form-msg" style="font-size:0.8rem;min-height:18px;color:#FCA5A5;"></div>
        <div style="display:flex;justify-content:flex-end;gap:0.6rem;margin-top:0.25rem;">
          <button type="button" id="cust-form-cancel" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #374151;background:transparent;color:#E5E7EB;cursor:pointer;">Cancel</button>
          <button type="submit" id="cust-form-submit" style="padding:0.45rem 1rem;border-radius:6px;border:1px solid #059669;background:#047857;color:#ECFDF5;font-weight:500;cursor:pointer;">${isEdit ? 'Save Changes' : 'Create Customer'}</button>
        </div>
      </form>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const closeModal = () => overlay.remove();
    modal.querySelector('#cust-modal-close').addEventListener('click', closeModal);
    modal.querySelector('#cust-form-cancel').addEventListener('click', closeModal);

    modal.querySelector('#cust-crud-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msgEl = modal.querySelector('#cust-form-msg');
      const submitBtn = modal.querySelector('#cust-form-submit');

      const custno = modal.querySelector('#cust-input-no').value.trim();
      const custname = modal.querySelector('#cust-input-name').value.trim();
      const address = modal.querySelector('#cust-input-addr').value.trim() || null;
      const payterm = modal.querySelector('#cust-input-term').value.trim() || null;

      if (!custno || !custname) {
        msgEl.textContent = 'Customer No. and Customer Name are required.';
        return;
      }

      submitBtn.disabled = true;
      msgEl.style.color = '#9CA3AF';
      msgEl.textContent = isEdit ? 'Updating customer...' : 'Saving customer...';

      const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;

      let opError = null;
      if (isEdit) {
        const { error } = await supabaseClient
          .from('customer')
          .update({
            custname,
            address,
            payterm,
            ...(canViewStampForRole(currentRole) ? { stamp: stampValue } : {}),
          })
          .eq('custno', existingCustomer.custno);
        opError = error;
      } else {
        const { error } = await supabaseClient.from('customer').insert({
          custno,
          custname,
          address,
          payterm,
          is_deleted: false,
          stamp: stampValue,
        });
        opError = error;
      }

      if (opError) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = opError.message || 'Failed to save customer.';
        submitBtn.disabled = false;
        return;
      }

      customerState.lastNotice = isEdit ? `Updated customer ${custno}.` : `Created customer ${custno}.`;
      showToast(customerState.lastNotice, 'success');
      closeModal();
      await refreshAllKpis();
      await renderCustomerModule();
    });
  }

  async function renderCustomerModule() {
    if (!hasCustomerRight('view')) {
      panelDescription.textContent = 'Access denied: Missing customers.view permission.';
      tableContainer.innerHTML = '';
      return;
    }

    if (!supabaseClient) {
      panelDescription.textContent = 'Supabase client not initialized.';
      tableContainer.innerHTML = '';
      return;
    }

    const canAdd = hasCustomerRight('add');
    const canEdit = hasCustomerRight('edit');
    const canDelete = hasCustomerRight('delete');
    const canRestore = hasCustomerRight('restore');
    const showStamp = canViewStampForRole(currentRole);

    panelDescription.textContent =
      'Search, filter by payment term or lifecycle status, create/edit accounts, and soft-delete or restore records.';

    tableContainer.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:0.6rem;align-items:center;justify-content:space-between;margin-bottom:0.85rem;">
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;flex:1 1 360px;">
          <input id="cust-search-input" type="search" value="${escapeHtml(customerState.search)}" placeholder="Search custno, name, or address..." style="min-width:220px;flex:1;padding:0.45rem 0.7rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;" />
          <select id="cust-term-filter" style="padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;">
            <option value="ALL" ${customerState.payterm === 'ALL' ? 'selected' : ''}>All Terms</option>
            <option value="COD" ${customerState.payterm === 'COD' ? 'selected' : ''}>COD</option>
            <option value="30D" ${customerState.payterm === '30D' ? 'selected' : ''}>30D</option>
            <option value="45D" ${customerState.payterm === '45D' ? 'selected' : ''}>45D</option>
          </select>
          <select id="cust-status-filter" style="padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;">
            <option value="active" ${customerState.lifecycle === 'active' ? 'selected' : ''}>Active Only</option>
            <option value="deleted" ${customerState.lifecycle === 'deleted' ? 'selected' : ''}>Archived (Deleted)</option>
            <option value="all" ${customerState.lifecycle === 'all' ? 'selected' : ''}>All Records</option>
          </select>
        </div>
        <div style="display:flex;gap:0.5rem;align-items:center;">
          <span id="cust-action-status" style="font-size:0.78rem;color:#6EE7B7;">${escapeHtml(customerState.lastNotice)}</span>
          ${
            canAdd
              ? '<button type="button" id="cust-add-btn" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.8rem;font-weight:500;cursor:pointer;">+ New Customer</button>'
              : ''
          }
        </div>
      </div>
      <div id="cust-table-wrap"><p class="ledger-empty-copy">Loading customers...</p></div>
    `;

    const wrapEl = document.getElementById('cust-table-wrap');
    const statusEl = document.getElementById('cust-action-status');

    let query = supabaseClient.from('customer').select('*').order('custno', { ascending: true }).limit(100);
    if (customerState.lifecycle === 'active') {
      query = query.eq('is_deleted', false);
    } else if (customerState.lifecycle === 'deleted') {
      query = query.eq('is_deleted', true);
    }
    if (customerState.payterm !== 'ALL') {
      query = query.eq('payterm', customerState.payterm);
    }

    const { data, error } = await query;
    if (error) {
      wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading customers: ${escapeHtml(error.message)}</p>`;
      return;
    }

    const termNeedle = customerState.search.trim().toLowerCase();
    const filteredRows = (data || []).filter((row) => {
      if (!termNeedle) return true;
      return (
        String(row.custno || '').toLowerCase().includes(termNeedle) ||
        String(row.custname || '').toLowerCase().includes(termNeedle) ||
        String(row.address || '').toLowerCase().includes(termNeedle)
      );
    });

    const showActionsCol = canEdit || canDelete || canRestore;
    const headers = [
      'CUSTNO',
      'CUSTNAME',
      'ADDRESS',
      'PAYTERM',
      'STATUS',
      ...(showStamp ? ['STAMP'] : []),
      ...(showActionsCol ? ['ACTIONS'] : []),
    ];

    const ths = headers
      .map(
        (h) =>
          `<th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">${escapeHtml(h)}</th>`
      )
      .join('');

    const trs = filteredRows
      .map((row) => {
        const isDeleted = Boolean(row.is_deleted);
        const statusBadge = isDeleted
          ? '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#451A1A;color:#FCA5A5;">DELETED</span>'
          : '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#064E3B;color:#6EE7B7;">ACTIVE</span>';

        const actionButtons = [];
        if (canEdit && !isDeleted) {
          actionButtons.push(
            `<button type="button" class="cust-edit-btn" data-custno="${escapeHtml(row.custno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Edit</button>`
          );
        }
        if (canDelete && !isDeleted) {
          actionButtons.push(
            `<button type="button" class="cust-delete-btn" data-custno="${escapeHtml(row.custno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Delete</button>`
          );
        }
        if (canRestore && isDeleted) {
          actionButtons.push(
            `<button type="button" class="cust-restore-btn" data-custno="${escapeHtml(row.custno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #065F46;background:#064E3B;color:#A7F3D0;cursor:pointer;">Restore</button>`
          );
        }

        return `
          <tr>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.custno)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.custname)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.address || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.payterm || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${statusBadge}</td>
            ${
              showStamp
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.stamp || '')}</td>`
                : ''
            }
            ${
              showActionsCol
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;"><div style="display:flex;gap:0.35rem;flex-wrap:wrap;">${actionButtons.join('') || '<span style="color:#6B7280;font-size:0.75rem;">—</span>'}</div></td>`
                : ''
            }
          </tr>
        `;
      })
      .join('');

    wrapEl.innerHTML = `
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr>${ths}</tr></thead>
        <tbody>${trs || `<tr><td colspan="${headers.length}" style="padding:0.75rem;color:#9CA3AF;">No matching customer records found.</td></tr>`}</tbody>
      </table>
    `;

    const rowByCustno = new Map((data || []).map((r) => [String(r.custno), r]));

    document.getElementById('cust-search-input')?.addEventListener('input', (e) => {
      customerState.search = e.target.value;
      renderCustomerModule();
    });
    document.getElementById('cust-term-filter')?.addEventListener('change', (e) => {
      customerState.payterm = e.target.value;
      renderCustomerModule();
    });
    document.getElementById('cust-status-filter')?.addEventListener('change', (e) => {
      customerState.lifecycle = e.target.value;
      renderCustomerModule();
    });
    document.getElementById('cust-add-btn')?.addEventListener('click', () => openCustomerFormModal(null));

    wrapEl.querySelectorAll('.cust-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = rowByCustno.get(btn.dataset.custno);
        if (rec) openCustomerFormModal(rec);
      });
    });

    wrapEl.querySelectorAll('.cust-delete-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const custno = btn.dataset.custno;
        if (!window.confirm(`Soft-delete customer ${custno}?`)) return;
        const { error: delErr } = await supabaseClient
          .from('customer')
          .update({ is_deleted: true, stamp: `${activeEmail} @ ${new Date().toISOString()}` })
          .eq('custno', custno);

        if (delErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = delErr.message || 'Soft delete failed.';
          }
          showToast(delErr.message || 'Soft delete failed.', 'error');
          return;
        }

        customerState.lastNotice = `Soft-deleted ${custno}.`;
        showToast(customerState.lastNotice, 'success');
        await refreshAllKpis();
        await renderCustomerModule();
      });
    });

    wrapEl.querySelectorAll('.cust-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const custno = btn.dataset.custno;
        const { error: resErr } = await supabaseClient
          .from('customer')
          .update({ is_deleted: false, stamp: `${activeEmail} @ ${new Date().toISOString()}` })
          .eq('custno', custno);

        if (resErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = resErr.message || 'Restore failed.';
          }
          showToast(resErr.message || 'Restore failed.', 'error');
          return;
        }

        customerState.lastNotice = `Restored ${custno}.`;
        showToast(customerState.lastNotice, 'success');
        await refreshAllKpis();
        await renderCustomerModule();
      });
    });
  }

  // ---------------- PRODUCT & PRICE HISTORY MODULE ----------------
  let productState = {
    search: '',
    unit: 'ALL',
    lifecycle: 'active',
    lastNotice: '',
  };

  function resolveCurrentPriceEntry(historyRowsForProd) {
    const validRows = (historyRowsForProd || []).filter((r) => !r.is_deleted);
    if (!validRows.length) return null;

    const today = todayIsoDate();
    const effectiveNowOrPast = validRows
      .filter((r) => String(r.effdate || '') <= today)
      .sort((a, b) => String(b.effdate || '').localeCompare(String(a.effdate || '')));

    if (effectiveNowOrPast.length) return effectiveNowOrPast[0];

    const sortedByEff = [...validRows].sort((a, b) =>
      String(b.effdate || '').localeCompare(String(a.effdate || ''))
    );
    return sortedByEff[0];
  }

  function openProductFormModal(existingProduct = null) {
    const isEdit = Boolean(existingProduct && existingProduct.prodcode);
    if (isEdit && !hasProductRight('edit')) return;
    if (!isEdit && !hasProductRight('add')) return;

    document.getElementById('product-form-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'product-form-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:520px;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">${isEdit ? 'Edit Product' : 'Add Product'}</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">Table: public.product (prodcode, description, unit)</p>
        </div>
        <button type="button" id="prod-modal-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      <form id="prod-crud-form" style="display:grid;gap:0.8rem;">
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Product Code (prodcode) *</label>
          <input type="text" id="prod-input-code" required maxlength="30" value="${escapeHtml(existingProduct?.prodcode || '')}" ${isEdit ? 'readonly' : ''} placeholder="e.g. SKU-001" style="width:100%;box-sizing:border-box;padding:0.5rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;${isEdit ? 'opacity:0.7;' : ''}" />
        </div>
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Description (description) *</label>
          <input type="text" id="prod-input-desc" required maxlength="255" value="${escapeHtml(existingProduct?.description || '')}" placeholder="e.g. Industrial Widget A" style="width:100%;box-sizing:border-box;padding:0.5rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
        </div>
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Unit (unit)</label>
          <input type="text" id="prod-input-unit" maxlength="30" value="${escapeHtml(existingProduct?.unit || '')}" placeholder="e.g. PC, BOX, KG, PACK" style="width:100%;box-sizing:border-box;padding:0.5rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
        </div>
        ${
          !isEdit && hasPriceRight('add')
            ? `
          <div style="border-top:1px solid #23252C;padding-top:0.75rem;display:grid;grid-template-columns:1fr 1fr;gap:0.65rem;">
            <div>
              <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Initial Unit Price (PHP)</label>
              <input type="number" step="0.01" min="0" id="prod-input-price" placeholder="e.g. 250.00" style="width:100%;box-sizing:border-box;padding:0.5rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
            </div>
            <div>
              <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Effective Date (effdate)</label>
              <input type="date" id="prod-input-effdate" value="${todayIsoDate()}" style="width:100%;box-sizing:border-box;padding:0.5rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
            </div>
          </div>
        `
            : ''
        }
        <div id="prod-form-msg" style="font-size:0.8rem;min-height:18px;color:#FCA5A5;"></div>
        <div style="display:flex;justify-content:flex-end;gap:0.6rem;margin-top:0.25rem;">
          <button type="button" id="prod-form-cancel" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #374151;background:transparent;color:#E5E7EB;cursor:pointer;">Cancel</button>
          <button type="submit" id="prod-form-submit" style="padding:0.45rem 1rem;border-radius:6px;border:1px solid #059669;background:#047857;color:#ECFDF5;font-weight:500;cursor:pointer;">${isEdit ? 'Save Changes' : 'Create Product'}</button>
        </div>
      </form>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const closeModal = () => overlay.remove();
    modal.querySelector('#prod-modal-close').addEventListener('click', closeModal);
    modal.querySelector('#prod-form-cancel').addEventListener('click', closeModal);

    modal.querySelector('#prod-crud-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msgEl = modal.querySelector('#prod-form-msg');
      const submitBtn = modal.querySelector('#prod-form-submit');

      const prodcode = modal.querySelector('#prod-input-code').value.trim();
      const description = modal.querySelector('#prod-input-desc').value.trim();
      const unit = modal.querySelector('#prod-input-unit').value.trim() || null;

      if (!prodcode || !description) {
        msgEl.textContent = 'Product Code and Description are required.';
        return;
      }

      submitBtn.disabled = true;
      msgEl.style.color = '#9CA3AF';
      msgEl.textContent = isEdit ? 'Updating product...' : 'Saving product...';

      const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;

      let opError = null;
      if (isEdit) {
        const { error } = await supabaseClient
          .from('product')
          .update({
            description,
            unit,
            ...(canViewStampForRole(currentRole) ? { stamp: stampValue } : {}),
          })
          .eq('prodcode', existingProduct.prodcode);
        opError = error;
      } else {
        const { error } = await supabaseClient.from('product').insert({
          prodcode,
          description,
          unit,
          is_deleted: false,
          stamp: stampValue,
        });
        opError = error;

        const priceInput = modal.querySelector('#prod-input-price')?.value;
        const effDateInput = modal.querySelector('#prod-input-effdate')?.value || todayIsoDate();
        if (!opError && priceInput !== undefined && priceInput !== '') {
          const parsedPrice = Number(priceInput);
          if (!Number.isNaN(parsedPrice) && parsedPrice >= 0) {
            const { error: priceErr } = await supabaseClient.from('pricehist').insert({
              prodcode,
              effdate: effDateInput,
              unitprice: parsedPrice,
              is_deleted: false,
              stamp: stampValue,
            });
            if (priceErr) opError = priceErr;
          }
        }
      }

      if (opError) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = opError.message || 'Failed to save product.';
        submitBtn.disabled = false;
        return;
      }

      productState.lastNotice = isEdit ? `Updated product ${prodcode}.` : `Created product ${prodcode}.`;
      showToast(productState.lastNotice, 'success');
      closeModal();
      await refreshAllKpis();
      await renderProductModule();
    });
  }

  async function openPriceHistoryModal(productRow) {
    if (!hasPriceRight('view')) return;

    document.getElementById('pricehist-modal-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'pricehist-modal-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:660px;max-height:86vh;overflow:auto;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    const canAddPrice = hasPriceRight('add') && !productRow.is_deleted;

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.9rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">Price History — ${escapeHtml(productRow.prodcode)}</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">${escapeHtml(productRow.description || '')} · Unit: ${escapeHtml(productRow.unit || '—')}</p>
        </div>
        <button type="button" id="ph-modal-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      ${
        canAddPrice
          ? `
        <form id="ph-add-form" style="display:grid;grid-template-columns:1fr 1fr auto;gap:0.6rem;align-items:end;background:#0F1117;border:1px solid #23252C;border-radius:8px;padding:0.75rem;margin-bottom:1rem;">
          <div>
            <label style="display:block;font-size:0.74rem;color:#9CA3AF;margin-bottom:0.2rem;">Effective Date (effdate) *</label>
            <input type="date" id="ph-input-effdate" required value="${todayIsoDate()}" style="width:100%;box-sizing:border-box;padding:0.42rem 0.6rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.82rem;" />
          </div>
          <div>
            <label style="display:block;font-size:0.74rem;color:#9CA3AF;margin-bottom:0.2rem;">Unit Price (PHP) *</label>
            <input type="number" step="0.01" min="0" id="ph-input-price" required placeholder="0.00" style="width:100%;box-sizing:border-box;padding:0.42rem 0.6rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.82rem;" />
          </div>
          <button type="submit" id="ph-add-btn" style="padding:0.46rem 0.85rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.8rem;font-weight:500;cursor:pointer;">+ Add Price</button>
        </form>
      `
          : ''
      }
      <div id="ph-msg" style="font-size:0.8rem;min-height:18px;margin-bottom:0.5rem;color:#6EE7B7;"></div>
      <div id="ph-list-wrap"><p class="ledger-empty-copy">Loading price history...</p></div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const closeModal = () => overlay.remove();
    modal.querySelector('#ph-modal-close').addEventListener('click', closeModal);

    const listWrap = modal.querySelector('#ph-list-wrap');
    const msgEl = modal.querySelector('#ph-msg');

    async function loadHistoryRows() {
      const { data, error } = await supabaseClient
        .from('pricehist')
        .select('*')
        .eq('prodcode', productRow.prodcode)
        .order('effdate', { ascending: false });

      if (error) {
        listWrap.innerHTML = `<p class="ledger-empty-copy">Error loading price history: ${escapeHtml(error.message)}</p>`;
        return;
      }

      const rows = data || [];
      const currentEntry = resolveCurrentPriceEntry(rows);
      const showStamp = canViewStampForRole(currentRole);

      if (!rows.length) {
        listWrap.innerHTML = '<p class="ledger-empty-copy">No price history entries recorded for this product yet.</p>';
        return;
      }

      const ths = ['EFFDATE', 'UNITPRICE', 'CURRENT', 'STATUS', ...(showStamp ? ['STAMP'] : [])]
        .map(
          (h) =>
            `<th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">${escapeHtml(h)}</th>`
        )
        .join('');

      const trs = rows
        .map((r) => {
          const isCurrent =
            currentEntry &&
            String(currentEntry.effdate) === String(r.effdate) &&
            Number(currentEntry.unitprice) === Number(r.unitprice) &&
            !r.is_deleted;

          return `
            <tr>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(r.effdate)}</td>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;font-weight:500;">${escapeHtml(formatPhp(r.unitprice))}</td>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.75rem;">${
                isCurrent
                  ? '<span style="padding:0.12rem 0.4rem;border-radius:4px;background:#064E3B;color:#6EE7B7;">CURRENT</span>'
                  : '<span style="color:#6B7280;">—</span>'
              }</td>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.75rem;">${
                r.is_deleted
                  ? '<span style="color:#FCA5A5;">DELETED</span>'
                  : '<span style="color:#A7F3D0;">ACTIVE</span>'
              }</td>
              ${
                showStamp
                  ? `<td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.78rem;color:#9CA3AF;">${escapeHtml(r.stamp || '')}</td>`
                  : ''
              }
            </tr>
          `;
        })
        .join('');

      listWrap.innerHTML = `
        <table style="width:100%;border-collapse:collapse;">
          <thead><tr>${ths}</tr></thead>
          <tbody>${trs}</tbody>
        </table>
      `;
    }

    await loadHistoryRows();

    modal.querySelector('#ph-add-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const effdate = modal.querySelector('#ph-input-effdate').value;
      const unitprice = Number(modal.querySelector('#ph-input-price').value);
      const addBtn = modal.querySelector('#ph-add-btn');

      if (!effdate || Number.isNaN(unitprice) || unitprice < 0) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = 'Please enter a valid effective date and non-negative unit price.';
        return;
      }

      addBtn.disabled = true;
      msgEl.style.color = '#9CA3AF';
      msgEl.textContent = 'Saving price history entry...';

      const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
      const { error } = await supabaseClient.from('pricehist').insert({
        prodcode: productRow.prodcode,
        effdate,
        unitprice,
        is_deleted: false,
        stamp: stampValue,
      });

      addBtn.disabled = false;
      if (error) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = error.message || 'Failed to save price history.';
        return;
      }

      msgEl.style.color = '#6EE7B7';
      msgEl.textContent = `Added price ${formatPhp(unitprice)} effective ${effdate}.`;
      showToast(`Price history updated for ${productRow.prodcode}.`, 'success');
      modal.querySelector('#ph-input-price').value = '';
      await loadHistoryRows();
      await renderProductModule();
    });
  }

  async function renderProductModule() {
    if (!hasProductRight('view')) {
      panelDescription.textContent = 'Access denied: Missing products.view permission.';
      tableContainer.innerHTML = '';
      return;
    }

    if (!supabaseClient) {
      panelDescription.textContent = 'Supabase client not initialized.';
      tableContainer.innerHTML = '';
      return;
    }

    const canAdd = hasProductRight('add');
    const canEdit = hasProductRight('edit');
    const canDelete = hasProductRight('delete');
    const canRestore = hasProductRight('restore');
    const canViewPrice = hasPriceRight('view');
    const showStamp = canViewStampForRole(currentRole);

    panelDescription.textContent =
      'Search SKUs, filter by unit or lifecycle status, view current PHP prices, inspect price history, and manage products.';

    tableContainer.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:0.6rem;align-items:center;justify-content:space-between;margin-bottom:0.85rem;">
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;flex:1 1 360px;">
          <input id="prod-search-input" type="search" value="${escapeHtml(productState.search)}" placeholder="Search prodcode, description, or unit..." style="min-width:220px;flex:1;padding:0.45rem 0.7rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;" />
          <input id="prod-unit-filter" type="text" value="${escapeHtml(productState.unit === 'ALL' ? '' : productState.unit)}" placeholder="Filter unit (e.g. PC, BOX)..." style="width:165px;padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;" />
          <select id="prod-status-filter" style="padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;">
            <option value="active" ${productState.lifecycle === 'active' ? 'selected' : ''}>Active Only</option>
            <option value="deleted" ${productState.lifecycle === 'deleted' ? 'selected' : ''}>Archived (Deleted)</option>
            <option value="all" ${productState.lifecycle === 'all' ? 'selected' : ''}>All Records</option>
          </select>
        </div>
        <div style="display:flex;gap:0.5rem;align-items:center;">
          <span id="prod-action-status" style="font-size:0.78rem;color:#6EE7B7;">${escapeHtml(productState.lastNotice)}</span>
          ${
            canAdd
              ? '<button type="button" id="prod-add-btn" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.8rem;font-weight:500;cursor:pointer;">+ New Product</button>'
              : ''
          }
        </div>
      </div>
      <div id="prod-table-wrap"><p class="ledger-empty-copy">Loading products...</p></div>
    `;

    const wrapEl = document.getElementById('prod-table-wrap');
    const statusEl = document.getElementById('prod-action-status');

    let prodQuery = supabaseClient.from('product').select('*').order('prodcode', { ascending: true }).limit(150);
    if (productState.lifecycle === 'active') {
      prodQuery = prodQuery.eq('is_deleted', false);
    } else if (productState.lifecycle === 'deleted') {
      prodQuery = prodQuery.eq('is_deleted', true);
    }

    const [{ data: prodData, error: prodErr }, { data: priceData }] = await Promise.all([
      prodQuery,
      canViewPrice
        ? supabaseClient.from('pricehist').select('*').order('effdate', { ascending: false }).limit(500)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (prodErr) {
      wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading products: ${escapeHtml(prodErr.message)}</p>`;
      return;
    }

    const historyByProdcode = new Map();
    for (const ph of priceData || []) {
      const code = String(ph.prodcode || '');
      if (!historyByProdcode.has(code)) historyByProdcode.set(code, []);
      historyByProdcode.get(code).push(ph);
    }

    const searchNeedle = productState.search.trim().toLowerCase();
    const unitNeedle = productState.unit.trim().toLowerCase();

    const filteredRows = (prodData || []).filter((row) => {
      if (unitNeedle && unitNeedle !== 'all') {
        if (!String(row.unit || '').toLowerCase().includes(unitNeedle)) return false;
      }
      if (!searchNeedle) return true;
      return (
        String(row.prodcode || '').toLowerCase().includes(searchNeedle) ||
        String(row.description || '').toLowerCase().includes(searchNeedle) ||
        String(row.unit || '').toLowerCase().includes(searchNeedle)
      );
    });

    const showActionsCol = canEdit || canDelete || canRestore || canViewPrice;

    const headers = [
      'PRODCODE',
      'DESCRIPTION',
      'UNIT',
      ...(canViewPrice ? ['CURRENT PRICE', 'EFF. DATE'] : []),
      'STATUS',
      ...(showStamp ? ['STAMP'] : []),
      ...(showActionsCol ? ['ACTIONS'] : []),
    ];

    const ths = headers
      .map(
        (h) =>
          `<th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">${escapeHtml(h)}</th>`
      )
      .join('');

    const trs = filteredRows
      .map((row) => {
        const isDeleted = Boolean(row.is_deleted);
        const currentPriceRow = canViewPrice
          ? resolveCurrentPriceEntry(historyByProdcode.get(String(row.prodcode)) || [])
          : null;

        const statusBadge = isDeleted
          ? '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#451A1A;color:#FCA5A5;">DELETED</span>'
          : '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#064E3B;color:#6EE7B7;">ACTIVE</span>';

        const actionButtons = [];
        if (canViewPrice) {
          actionButtons.push(
            `<button type="button" class="prod-history-btn" data-prodcode="${escapeHtml(row.prodcode)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #3B82F6;background:#172554;color:#BFDBFE;cursor:pointer;">Price History</button>`
          );
        }
        if (canEdit && !isDeleted) {
          actionButtons.push(
            `<button type="button" class="prod-edit-btn" data-prodcode="${escapeHtml(row.prodcode)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Edit</button>`
          );
        }
        if (canDelete && !isDeleted) {
          actionButtons.push(
            `<button type="button" class="prod-delete-btn" data-prodcode="${escapeHtml(row.prodcode)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Delete</button>`
          );
        }
        if (canRestore && isDeleted) {
          actionButtons.push(
            `<button type="button" class="prod-restore-btn" data-prodcode="${escapeHtml(row.prodcode)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #065F46;background:#064E3B;color:#A7F3D0;cursor:pointer;">Restore</button>`
          );
        }

        return `
          <tr>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.prodcode)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.description || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.unit || '')}</td>
            ${
              canViewPrice
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#A7F3D0;font-weight:500;">${escapeHtml(
                    currentPriceRow ? formatPhp(currentPriceRow.unitprice) : '—'
                  )}</td>
                  <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.8rem;color:#9CA3AF;">${escapeHtml(
                    currentPriceRow?.effdate || '—'
                  )}</td>`
                : ''
            }
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${statusBadge}</td>
            ${
              showStamp
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.stamp || '')}</td>`
                : ''
            }
            ${
              showActionsCol
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;"><div style="display:flex;gap:0.35rem;flex-wrap:wrap;">${actionButtons.join('') || '<span style="color:#6B7280;font-size:0.75rem;">—</span>'}</div></td>`
                : ''
            }
          </tr>
        `;
      })
      .join('');

    wrapEl.innerHTML = `
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr>${ths}</tr></thead>
        <tbody>${trs || `<tr><td colspan="${headers.length}" style="padding:0.75rem;color:#9CA3AF;">No matching product records found.</td></tr>`}</tbody>
      </table>
    `;

    const rowByProdcode = new Map((prodData || []).map((r) => [String(r.prodcode), r]));

    document.getElementById('prod-search-input')?.addEventListener('input', (e) => {
      productState.search = e.target.value;
      renderProductModule();
    });
    document.getElementById('prod-unit-filter')?.addEventListener('input', (e) => {
      productState.unit = e.target.value || 'ALL';
      renderProductModule();
    });
    document.getElementById('prod-status-filter')?.addEventListener('change', (e) => {
      productState.lifecycle = e.target.value;
      renderProductModule();
    });
    document.getElementById('prod-add-btn')?.addEventListener('click', () => openProductFormModal(null));

    wrapEl.querySelectorAll('.prod-history-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = rowByProdcode.get(btn.dataset.prodcode);
        if (rec) openPriceHistoryModal(rec);
      });
    });

    wrapEl.querySelectorAll('.prod-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = rowByProdcode.get(btn.dataset.prodcode);
        if (rec) openProductFormModal(rec);
      });
    });

    wrapEl.querySelectorAll('.prod-delete-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const prodcode = btn.dataset.prodcode;
        if (!window.confirm(`Soft-delete product ${prodcode}?`)) return;
        const { error: delErr } = await supabaseClient
          .from('product')
          .update({ is_deleted: true, stamp: `${activeEmail} @ ${new Date().toISOString()}` })
          .eq('prodcode', prodcode);

        if (delErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = delErr.message || 'Soft delete failed.';
          }
          showToast(delErr.message || 'Soft delete failed.', 'error');
          return;
        }

        productState.lastNotice = `Soft-deleted ${prodcode}.`;
        showToast(productState.lastNotice, 'success');
        await refreshAllKpis();
        await renderProductModule();
      });
    });

    wrapEl.querySelectorAll('.prod-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const prodcode = btn.dataset.prodcode;
        const { error: resErr } = await supabaseClient
          .from('product')
          .update({ is_deleted: false, stamp: `${activeEmail} @ ${new Date().toISOString()}` })
          .eq('prodcode', prodcode);

        if (resErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = resErr.message || 'Restore failed.';
          }
          showToast(resErr.message || 'Restore failed.', 'error');
          return;
        }

        productState.lastNotice = `Restored ${prodcode}.`;
        showToast(productState.lastNotice, 'success');
        await refreshAllKpis();
        await renderProductModule();
      });
    });
  }

  // ---------------- EMPLOYEE MODULE ----------------
  let employeeState = {
    search: '',
    gender: 'ALL',
    lifecycle: 'active',
    lastNotice: '',
  };

  function openEmployeeFormModal(existingEmp = null) {
    const isEdit = Boolean(existingEmp && existingEmp.empno);
    if (isEdit && !hasEmployeeRight('edit')) return;
    if (!isEdit && !hasEmployeeRight('add')) return;

    document.getElementById('employee-form-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'employee-form-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:560px;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    const currentGender = String(existingEmp?.gender || 'M').trim().toUpperCase();

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">${isEdit ? 'Edit Employee' : 'Add Employee'}</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">Table: public.employee (empno, lastname, firstname, gender, birthdate, hiredate, sepdate)</p>
        </div>
        <button type="button" id="emp-modal-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      <form id="emp-crud-form" style="display:grid;gap:0.75rem;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.65rem;">
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Employee No. (empno) *</label>
            <input type="text" id="emp-input-no" required maxlength="30" value="${escapeHtml(existingEmp?.empno || '')}" ${isEdit ? 'readonly' : ''} placeholder="e.g. EMP-001" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;${isEdit ? 'opacity:0.7;' : ''}" />
          </div>
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Gender (gender)</label>
            <select id="emp-input-gender" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;">
              <option value="M" ${currentGender === 'M' ? 'selected' : ''}>M</option>
              <option value="F" ${currentGender === 'F' ? 'selected' : ''}>F</option>
            </select>
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.65rem;">
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Last Name (lastname) *</label>
            <input type="text" id="emp-input-last" required maxlength="100" value="${escapeHtml(existingEmp?.lastname || '')}" placeholder="e.g. Dela Cruz" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
          </div>
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">First Name (firstname) *</label>
            <input type="text" id="emp-input-first" required maxlength="100" value="${escapeHtml(existingEmp?.firstname || '')}" placeholder="e.g. Juan" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
          </div>
        </div>
        <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:0.65rem;">
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Birthdate</label>
            <input type="date" id="emp-input-bday" value="${escapeHtml(existingEmp?.birthdate || '')}" style="width:100%;box-sizing:border-box;padding:0.45rem 0.55rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;font-size:0.8rem;" />
          </div>
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Hire Date</label>
            <input type="date" id="emp-input-hire" value="${escapeHtml(existingEmp?.hiredate || '')}" style="width:100%;box-sizing:border-box;padding:0.45rem 0.55rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;font-size:0.8rem;" />
          </div>
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Separation Date</label>
            <input type="date" id="emp-input-sep" value="${escapeHtml(existingEmp?.sepdate || '')}" style="width:100%;box-sizing:border-box;padding:0.45rem 0.55rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;font-size:0.8rem;" />
          </div>
        </div>
        <div id="emp-form-msg" style="font-size:0.8rem;min-height:18px;color:#FCA5A5;"></div>
        <div style="display:flex;justify-content:flex-end;gap:0.6rem;margin-top:0.25rem;">
          <button type="button" id="emp-form-cancel" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #374151;background:transparent;color:#E5E7EB;cursor:pointer;">Cancel</button>
          <button type="submit" id="emp-form-submit" style="padding:0.45rem 1rem;border-radius:6px;border:1px solid #059669;background:#047857;color:#ECFDF5;font-weight:500;cursor:pointer;">${isEdit ? 'Save Changes' : 'Create Employee'}</button>
        </div>
      </form>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const closeModal = () => overlay.remove();
    modal.querySelector('#emp-modal-close').addEventListener('click', closeModal);
    modal.querySelector('#emp-form-cancel').addEventListener('click', closeModal);

    modal.querySelector('#emp-crud-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msgEl = modal.querySelector('#emp-form-msg');
      const submitBtn = modal.querySelector('#emp-form-submit');

      const empno = modal.querySelector('#emp-input-no').value.trim();
      const lastname = modal.querySelector('#emp-input-last').value.trim();
      const firstname = modal.querySelector('#emp-input-first').value.trim();
      const gender = modal.querySelector('#emp-input-gender').value.trim() || null;
      const birthdate = modal.querySelector('#emp-input-bday').value || null;
      const hiredate = modal.querySelector('#emp-input-hire').value || null;
      const sepdate = modal.querySelector('#emp-input-sep').value || null;

      if (!empno || !lastname || !firstname) {
        msgEl.textContent = 'Employee No., Last Name, and First Name are required.';
        return;
      }

      submitBtn.disabled = true;
      msgEl.style.color = '#9CA3AF';
      msgEl.textContent = isEdit ? 'Updating employee...' : 'Saving employee...';

      const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;

      let opError = null;
      if (isEdit) {
        const { error } = await supabaseClient
          .from('employee')
          .update({
            lastname,
            firstname,
            gender,
            birthdate,
            hiredate,
            sepdate,
            ...(canViewStampForRole(currentRole) ? { stamp: stampValue } : {}),
          })
          .eq('empno', existingEmp.empno);
        opError = error;
      } else {
        const { error } = await supabaseClient.from('employee').insert({
          empno,
          lastname,
          firstname,
          gender,
          birthdate,
          hiredate,
          sepdate,
          is_deleted: false,
          stamp: stampValue,
        });
        opError = error;
      }

      if (opError) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = opError.message || 'Failed to save employee.';
        submitBtn.disabled = false;
        return;
      }

      employeeState.lastNotice = isEdit ? `Updated employee ${empno}.` : `Created employee ${empno}.`;
      showToast(employeeState.lastNotice, 'success');
      closeModal();
      await refreshAllKpis();
      await renderEmployeeModule();
    });
  }

  async function renderEmployeeModule() {
    if (!hasEmployeeRight('view')) {
      panelDescription.textContent = 'Access denied: Missing employees.view permission.';
      tableContainer.innerHTML = '';
      return;
    }

    if (!supabaseClient) {
      panelDescription.textContent = 'Supabase client not initialized.';
      tableContainer.innerHTML = '';
      return;
    }

    const canAdd = hasEmployeeRight('add');
    const canEdit = hasEmployeeRight('edit');
    const canDelete = hasEmployeeRight('delete');
    const canRestore = hasEmployeeRight('restore');
    const showStamp = canViewStampForRole(currentRole);

    panelDescription.textContent =
      'Search employees, filter by gender or lifecycle status, add/edit personnel records, and soft-delete or restore entries.';

    tableContainer.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:0.6rem;align-items:center;justify-content:space-between;margin-bottom:0.85rem;">
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;flex:1 1 360px;">
          <input id="emp-search-input" type="search" value="${escapeHtml(employeeState.search)}" placeholder="Search empno, last name, or first name..." style="min-width:220px;flex:1;padding:0.45rem 0.7rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;" />
          <select id="emp-gender-filter" style="padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;">
            <option value="ALL" ${employeeState.gender === 'ALL' ? 'selected' : ''}>All Genders</option>
            <option value="M" ${employeeState.gender === 'M' ? 'selected' : ''}>M</option>
            <option value="F" ${employeeState.gender === 'F' ? 'selected' : ''}>F</option>
          </select>
          <select id="emp-status-filter" style="padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;">
            <option value="active" ${employeeState.lifecycle === 'active' ? 'selected' : ''}>Active Only</option>
            <option value="deleted" ${employeeState.lifecycle === 'deleted' ? 'selected' : ''}>Archived (Deleted)</option>
            <option value="all" ${employeeState.lifecycle === 'all' ? 'selected' : ''}>All Records</option>
          </select>
        </div>
        <div style="display:flex;gap:0.5rem;align-items:center;">
          <span id="emp-action-status" style="font-size:0.78rem;color:#6EE7B7;">${escapeHtml(employeeState.lastNotice)}</span>
          ${
            canAdd
              ? '<button type="button" id="emp-add-btn" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.8rem;font-weight:500;cursor:pointer;">+ New Employee</button>'
              : ''
          }
        </div>
      </div>
      <div id="emp-table-wrap"><p class="ledger-empty-copy">Loading employees...</p></div>
    `;

    const wrapEl = document.getElementById('emp-table-wrap');
    const statusEl = document.getElementById('emp-action-status');

    let query = supabaseClient.from('employee').select('*').order('empno', { ascending: true }).limit(150);
    if (employeeState.lifecycle === 'active') {
      query = query.eq('is_deleted', false);
    } else if (employeeState.lifecycle === 'deleted') {
      query = query.eq('is_deleted', true);
    }
    if (employeeState.gender !== 'ALL') {
      query = query.eq('gender', employeeState.gender);
    }

    const { data, error } = await query;
    if (error) {
      wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading employees: ${escapeHtml(error.message)}</p>`;
      return;
    }

    const needle = employeeState.search.trim().toLowerCase();
    const filteredRows = (data || []).filter((row) => {
      if (!needle) return true;
      return (
        String(row.empno || '').toLowerCase().includes(needle) ||
        String(row.lastname || '').toLowerCase().includes(needle) ||
        String(row.firstname || '').toLowerCase().includes(needle)
      );
    });

    const showActionsCol = canEdit || canDelete || canRestore;
    const headers = [
      'EMPNO',
      'LASTNAME',
      'FIRSTNAME',
      'GENDER',
      'BIRTHDATE',
      'HIREDATE',
      'SEPDATE',
      'STATUS',
      ...(showStamp ? ['STAMP'] : []),
      ...(showActionsCol ? ['ACTIONS'] : []),
    ];

    const ths = headers
      .map(
        (h) =>
          `<th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">${escapeHtml(h)}</th>`
      )
      .join('');

    const trs = filteredRows
      .map((row) => {
        const isDeleted = Boolean(row.is_deleted);
        const statusBadge = isDeleted
          ? '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#451A1A;color:#FCA5A5;">DELETED</span>'
          : '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#064E3B;color:#6EE7B7;">ACTIVE</span>';

        const actionButtons = [];
        if (canEdit && !isDeleted) {
          actionButtons.push(
            `<button type="button" class="emp-edit-btn" data-empno="${escapeHtml(row.empno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Edit</button>`
          );
        }
        if (canDelete && !isDeleted) {
          actionButtons.push(
            `<button type="button" class="emp-delete-btn" data-empno="${escapeHtml(row.empno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Delete</button>`
          );
        }
        if (canRestore && isDeleted) {
          actionButtons.push(
            `<button type="button" class="emp-restore-btn" data-empno="${escapeHtml(row.empno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #065F46;background:#064E3B;color:#A7F3D0;cursor:pointer;">Restore</button>`
          );
        }

        return `
          <tr>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.empno)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.lastname || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.firstname || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(String(row.gender || '').trim())}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.birthdate || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.hiredate || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.sepdate || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${statusBadge}</td>
            ${
              showStamp
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.stamp || '')}</td>`
                : ''
            }
            ${
              showActionsCol
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;"><div style="display:flex;gap:0.35rem;flex-wrap:wrap;">${actionButtons.join('') || '<span style="color:#6B7280;font-size:0.75rem;">—</span>'}</div></td>`
                : ''
            }
          </tr>
        `;
      })
      .join('');

    wrapEl.innerHTML = `
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr>${ths}</tr></thead>
        <tbody>${trs || `<tr><td colspan="${headers.length}" style="padding:0.75rem;color:#9CA3AF;">No matching employee records found.</td></tr>`}</tbody>
      </table>
    `;

    const rowByEmpno = new Map((data || []).map((r) => [String(r.empno), r]));

    document.getElementById('emp-search-input')?.addEventListener('input', (e) => {
      employeeState.search = e.target.value;
      renderEmployeeModule();
    });
    document.getElementById('emp-gender-filter')?.addEventListener('change', (e) => {
      employeeState.gender = e.target.value;
      renderEmployeeModule();
    });
    document.getElementById('emp-status-filter')?.addEventListener('change', (e) => {
      employeeState.lifecycle = e.target.value;
      renderEmployeeModule();
    });
    document.getElementById('emp-add-btn')?.addEventListener('click', () => openEmployeeFormModal(null));

    wrapEl.querySelectorAll('.emp-edit-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = rowByEmpno.get(btn.dataset.empno);
        if (rec) openEmployeeFormModal(rec);
      });
    });

    wrapEl.querySelectorAll('.emp-delete-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const empno = btn.dataset.empno;
        if (!window.confirm(`Soft-delete employee ${empno}?`)) return;
        const { error: delErr } = await supabaseClient
          .from('employee')
          .update({ is_deleted: true, stamp: `${activeEmail} @ ${new Date().toISOString()}` })
          .eq('empno', empno);

        if (delErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = delErr.message || 'Soft delete failed.';
          }
          showToast(delErr.message || 'Soft delete failed.', 'error');
          return;
        }

        employeeState.lastNotice = `Soft-deleted ${empno}.`;
        showToast(employeeState.lastNotice, 'success');
        await refreshAllKpis();
        await renderEmployeeModule();
      });
    });

    wrapEl.querySelectorAll('.emp-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const empno = btn.dataset.empno;
        const { error: resErr } = await supabaseClient
          .from('employee')
          .update({ is_deleted: false, stamp: `${activeEmail} @ ${new Date().toISOString()}` })
          .eq('empno', empno);

        if (resErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = resErr.message || 'Restore failed.';
          }
          showToast(resErr.message || 'Restore failed.', 'error');
          return;
        }

        employeeState.lastNotice = `Restored ${empno}.`;
        showToast(employeeState.lastNotice, 'success');
        await refreshAllKpis();
        await renderEmployeeModule();
      });
    });
  }

  // ---------------- SALES & SALESDETAIL MODULE ----------------
  let salesState = {
    search: '',
    lifecycle: 'active',
    lastNotice: '',
  };

  function getPriceForProductOnDate(priceRowsForProd, refDate) {
    const valid = (priceRowsForProd || []).filter((r) => !r.is_deleted);
    if (!valid.length) return null;
    const cutoff = refDate || todayIsoDate();
    const eligible = valid
      .filter((r) => String(r.effdate || '') <= cutoff)
      .sort((a, b) => String(b.effdate || '').localeCompare(String(a.effdate || '')));
    if (eligible.length) return Number(eligible[0].unitprice);
    const sorted = [...valid].sort((a, b) => String(b.effdate || '').localeCompare(String(a.effdate || '')));
    return Number(sorted[0].unitprice);
  }

  async function openNewSaleModal(customersList, employeesList, productsList, priceByProdcode) {
    if (!hasSalesRight('add')) return;
    document.getElementById('sales-form-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'sales-form-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:680px;max-height:88vh;overflow:auto;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    const custOptions = (customersList || [])
      .map(
        (c) =>
          `<option value="${escapeHtml(c.custno)}">${escapeHtml(c.custno)} — ${escapeHtml(c.custname || '')} (${escapeHtml(c.payterm || '')})</option>`
      )
      .join('');

    const empOptions = (employeesList || [])
      .map(
        (e) =>
          `<option value="${escapeHtml(e.empno)}">${escapeHtml(e.empno)} — ${escapeHtml(e.lastname || '')}, ${escapeHtml(e.firstname || '')}</option>`
      )
      .join('');

    const prodOptions = (productsList || [])
      .map(
        (p) =>
          `<option value="${escapeHtml(p.prodcode)}">${escapeHtml(p.prodcode)} — ${escapeHtml(p.description || '')} (${escapeHtml(p.unit || '')})</option>`
      )
      .join('');

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">Create Sales Transaction</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">Tables: public.sales & public.salesdetail</p>
        </div>
        <button type="button" id="sale-modal-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      <form id="sale-create-form" style="display:grid;gap:0.8rem;">
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.65rem;">
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Transaction No. (transno) *</label>
            <input type="text" id="sale-input-transno" required maxlength="30" placeholder="e.g. INV-2026-001" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
          </div>
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Sales Date (salesdate) *</label>
            <input type="date" id="sale-input-date" required value="${todayIsoDate()}" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
          </div>
        </div>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.65rem;">
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Customer (custno)</label>
            <select id="sale-input-custno" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;">
              <option value="">— Select Customer —</option>
              ${custOptions}
            </select>
          </div>
          <div>
            <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Employee (empno)</label>
            <select id="sale-input-empno" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;">
              <option value="">— Select Employee —</option>
              ${empOptions}
            </select>
          </div>
        </div>

        <div style="border:1px solid #23252C;border-radius:8px;padding:0.75rem;background:#0F1117;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem;">
            <span style="font-size:0.82rem;font-weight:600;color:#E5E7EB;">Line Items (salesdetail)</span>
            <button type="button" id="sale-add-line-btn" style="padding:0.25rem 0.6rem;font-size:0.75rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">+ Add Line</button>
          </div>
          <div id="sale-lines-container" style="display:grid;gap:0.5rem;"></div>
          <div id="sale-total-preview" style="margin-top:0.7rem;text-align:right;font-size:0.88rem;font-weight:600;color:#A7F3D0;">Estimated Total: ₱0.00</div>
        </div>

        <div id="sale-form-msg" style="font-size:0.8rem;min-height:18px;color:#FCA5A5;"></div>
        <div style="display:flex;justify-content:flex-end;gap:0.6rem;margin-top:0.25rem;">
          <button type="button" id="sale-form-cancel" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #374151;background:transparent;color:#E5E7EB;cursor:pointer;">Cancel</button>
          <button type="submit" id="sale-form-submit" style="padding:0.45rem 1rem;border-radius:6px;border:1px solid #059669;background:#047857;color:#ECFDF5;font-weight:500;cursor:pointer;">Save Sale</button>
        </div>
      </form>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    const linesContainer = modal.querySelector('#sale-lines-container');
    const totalPreviewEl = modal.querySelector('#sale-total-preview');
    const dateInputEl = modal.querySelector('#sale-input-date');

    function recomputeSalePreview() {
      const refDate = dateInputEl?.value || todayIsoDate();
      let grandTotal = 0;
      linesContainer.querySelectorAll('.sale-line-row').forEach((rowEl) => {
        const prodcode = rowEl.querySelector('.sale-line-prod')?.value || '';
        const qty = Number(rowEl.querySelector('.sale-line-qty')?.value || 0);
        const unitPrice = getPriceForProductOnDate(priceByProdcode.get(prodcode) || [], refDate);
        const priceEl = rowEl.querySelector('.sale-line-price');
        const subEl = rowEl.querySelector('.sale-line-sub');

        if (unitPrice !== null && !Number.isNaN(unitPrice)) {
          const lineTotal = (Number.isNaN(qty) ? 0 : qty) * unitPrice;
          grandTotal += lineTotal;
          if (priceEl) priceEl.textContent = formatPhp(unitPrice);
          if (subEl) subEl.textContent = formatPhp(lineTotal);
        } else {
          if (priceEl) priceEl.textContent = 'No price';
          if (subEl) subEl.textContent = '—';
        }
      });
      if (totalPreviewEl) {
        totalPreviewEl.textContent = `Estimated Total: ${formatPhp(grandTotal)}`;
      }
    }

    function addLineRow(defaultProd = '', defaultQty = 1) {
      const row = document.createElement('div');
      row.className = 'sale-line-row';
      row.style.cssText =
        'display:grid;grid-template-columns:2fr 85px 95px 95px 32px;gap:0.45rem;align-items:center;';
      row.innerHTML = `
        <select class="sale-line-prod" style="padding:0.4rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.8rem;">
          <option value="">Select Product...</option>
          ${prodOptions}
        </select>
        <input type="number" class="sale-line-qty" min="0.01" step="0.01" value="${escapeHtml(defaultQty)}" style="padding:0.4rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.8rem;" />
        <span class="sale-line-price" style="font-size:0.78rem;color:#9CA3AF;">—</span>
        <span class="sale-line-sub" style="font-size:0.78rem;color:#E5E7EB;font-weight:500;">—</span>
        <button type="button" class="sale-remove-line-btn" title="Remove line" style="padding:0.3rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#FCA5A5;cursor:pointer;">✕</button>
      `;

      const selectEl = row.querySelector('.sale-line-prod');
      if (defaultProd) selectEl.value = defaultProd;

      selectEl.addEventListener('change', recomputeSalePreview);
      row.querySelector('.sale-line-qty').addEventListener('input', recomputeSalePreview);
      row.querySelector('.sale-remove-line-btn').addEventListener('click', () => {
        if (linesContainer.querySelectorAll('.sale-line-row').length > 1) {
          row.remove();
          recomputeSalePreview();
        }
      });

      linesContainer.appendChild(row);
      recomputeSalePreview();
    }

    addLineRow(productsList?.[0]?.prodcode || '', 1);
    dateInputEl.addEventListener('change', recomputeSalePreview);
    modal.querySelector('#sale-add-line-btn').addEventListener('click', () => addLineRow('', 1));

    const closeModal = () => overlay.remove();
    modal.querySelector('#sale-modal-close').addEventListener('click', closeModal);
    modal.querySelector('#sale-form-cancel').addEventListener('click', closeModal);

    modal.querySelector('#sale-create-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const msgEl = modal.querySelector('#sale-form-msg');
      const submitBtn = modal.querySelector('#sale-form-submit');

      const transno = modal.querySelector('#sale-input-transno').value.trim();
      const salesdate = modal.querySelector('#sale-input-date').value || todayIsoDate();
      const custno = modal.querySelector('#sale-input-custno').value.trim() || null;
      const empno = modal.querySelector('#sale-input-empno').value.trim() || null;

      if (!transno) {
        msgEl.textContent = 'Transaction No. (transno) is required.';
        return;
      }

      const lineItems = [];
      linesContainer.querySelectorAll('.sale-line-row').forEach((rowEl) => {
        const prodcode = rowEl.querySelector('.sale-line-prod').value.trim();
        const quantity = Number(rowEl.querySelector('.sale-line-qty').value);
        if (prodcode && !Number.isNaN(quantity) && quantity > 0) {
          lineItems.push({ prodcode, quantity });
        }
      });

      if (!lineItems.length) {
        msgEl.textContent = 'Add at least one valid line item with product and quantity > 0.';
        return;
      }

      submitBtn.disabled = true;
      msgEl.style.color = '#9CA3AF';
      msgEl.textContent = 'Saving sale and line items...';

      const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;

      const { error: saleErr } = await supabaseClient.from('sales').insert({
        transno,
        salesdate,
        custno,
        empno,
        is_deleted: false,
        stamp: stampValue,
      });

      if (saleErr) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = saleErr.message || 'Failed to create sales header.';
        submitBtn.disabled = false;
        return;
      }

      const detailPayloads = lineItems.map((item) => ({
        transno,
        prodcode: item.prodcode,
        quantity: item.quantity,
        is_deleted: false,
        stamp: stampValue,
      }));

      const { error: detErr } = await supabaseClient.from('salesdetail').insert(detailPayloads);
      if (detErr) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = detErr.message || 'Sale header saved, but failed to save line items.';
        submitBtn.disabled = false;
        return;
      }

      salesState.lastNotice = `Created sale ${transno} (${lineItems.length} line item(s)).`;
      showToast(salesState.lastNotice, 'success');
      closeModal();
      await refreshAllKpis();
      await renderSalesModule();
    });
  }

  async function openSaleDetailsModal(saleRow, priceByProdcode) {
    document.getElementById('saledetail-modal-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'saledetail-modal-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:680px;max-height:86vh;overflow:auto;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.9rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">Sales Details — ${escapeHtml(saleRow.transno)}</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">Date: ${escapeHtml(saleRow.salesdate || '—')} · Customer: ${escapeHtml(saleRow.custno || '—')} · Employee: ${escapeHtml(saleRow.empno || '—')}</p>
        </div>
        <button type="button" id="sd-modal-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      <div id="sd-list-wrap"><p class="ledger-empty-copy">Loading line items...</p></div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    modal.querySelector('#sd-modal-close').addEventListener('click', () => overlay.remove());

    const listWrap = modal.querySelector('#sd-list-wrap');
    const { data, error } = await supabaseClient
      .from('salesdetail')
      .select('*')
      .eq('transno', saleRow.transno)
      .eq('is_deleted', false);

    if (error) {
      listWrap.innerHTML = `<p class="ledger-empty-copy">Error loading line items: ${escapeHtml(error.message)}</p>`;
      return;
    }

    const items = data || [];
    if (!items.length) {
      listWrap.innerHTML = '<p class="ledger-empty-copy">No active line items found for this transaction.</p>';
      return;
    }

    let grandTotal = 0;
    const trs = items
      .map((item) => {
        const qty = Number(item.quantity || 0);
        const unitPrice = getPriceForProductOnDate(
          priceByProdcode.get(String(item.prodcode || '')) || [],
          saleRow.salesdate
        );
        const lineTotal = unitPrice !== null ? qty * unitPrice : null;
        if (lineTotal !== null) grandTotal += lineTotal;

        return `
          <tr>
            <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(item.prodcode)}</td>
            <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(qty)}</td>
            <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#9CA3AF;">${escapeHtml(unitPrice !== null ? formatPhp(unitPrice) : '—')}</td>
            <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#A7F3D0;font-weight:500;">${escapeHtml(lineTotal !== null ? formatPhp(lineTotal) : '—')}</td>
          </tr>
        `;
      })
      .join('');

    listWrap.innerHTML = `
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr>
            <th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">PRODCODE</th>
            <th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">QUANTITY</th>
            <th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">UNIT PRICE</th>
            <th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">LINE AMOUNT</th>
          </tr>
        </thead>
        <tbody>${trs}</tbody>
      </table>
      <div style="margin-top:0.8rem;text-align:right;font-size:0.9rem;font-weight:600;color:#A7F3D0;">
        Transaction Total: ${escapeHtml(formatPhp(grandTotal))}
      </div>
    `;
  }

  async function renderSalesModule() {
    if (!hasSalesRight('view')) {
      panelDescription.textContent = 'Access denied: Missing sales.view permission.';
      tableContainer.innerHTML = '';
      return;
    }

    if (!supabaseClient) {
      panelDescription.textContent = 'Supabase client not initialized.';
      tableContainer.innerHTML = '';
      return;
    }

    const canAdd = hasSalesRight('add');
    const canDelete = hasSalesRight('delete');
    const canRestore = hasSalesRight('restore');
    const showStamp = canViewStampForRole(currentRole);

    panelDescription.textContent =
      'Search sales transactions, create new sales with line items, view item breakdown & PHP totals, and soft-delete or restore records.';

    tableContainer.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:0.6rem;align-items:center;justify-content:space-between;margin-bottom:0.85rem;">
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;flex:1 1 360px;">
          <input id="sale-search-input" type="search" value="${escapeHtml(salesState.search)}" placeholder="Search transno, custno, or empno..." style="min-width:220px;flex:1;padding:0.45rem 0.7rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;" />
          <select id="sale-status-filter" style="padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;">
            <option value="active" ${salesState.lifecycle === 'active' ? 'selected' : ''}>Active Only</option>
            <option value="deleted" ${salesState.lifecycle === 'deleted' ? 'selected' : ''}>Archived (Deleted)</option>
            <option value="all" ${salesState.lifecycle === 'all' ? 'selected' : ''}>All Records</option>
          </select>
        </div>
        <div style="display:flex;gap:0.5rem;align-items:center;">
          <span id="sale-action-status" style="font-size:0.78rem;color:#6EE7B7;">${escapeHtml(salesState.lastNotice)}</span>
          ${
            canAdd
              ? '<button type="button" id="sale-add-btn" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.8rem;font-weight:500;cursor:pointer;">+ New Sale</button>'
              : ''
          }
        </div>
      </div>
      <div id="sale-table-wrap"><p class="ledger-empty-copy">Loading sales transactions...</p></div>
    `;

    const wrapEl = document.getElementById('sale-table-wrap');
    const statusEl = document.getElementById('sale-action-status');

    let saleQuery = supabaseClient
      .from('sales')
      .select('*')
      .order('salesdate', { ascending: false })
      .limit(150);

    if (salesState.lifecycle === 'active') {
      saleQuery = saleQuery.eq('is_deleted', false);
    } else if (salesState.lifecycle === 'deleted') {
      saleQuery = saleQuery.eq('is_deleted', true);
    }

    const [
      { data: saleData, error: saleErr },
      { data: detailData },
      { data: priceData },
      { data: custData },
      { data: empData },
      { data: prodData },
    ] = await Promise.all([
      saleQuery,
      supabaseClient.from('salesdetail').select('*').eq('is_deleted', false).limit(1000),
      supabaseClient.from('pricehist').select('*').eq('is_deleted', false).order('effdate', { ascending: false }).limit(1000),
      supabaseClient.from('customer').select('custno, custname, payterm').eq('is_deleted', false).limit(300),
      supabaseClient.from('employee').select('empno, lastname, firstname').eq('is_deleted', false).limit(300),
      supabaseClient.from('product').select('prodcode, description, unit').eq('is_deleted', false).limit(300),
    ]);

    if (saleErr) {
      wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading sales: ${escapeHtml(saleErr.message)}</p>`;
      return;
    }

    const priceByProdcode = new Map();
    for (const ph of priceData || []) {
      const code = String(ph.prodcode || '');
      if (!priceByProdcode.has(code)) priceByProdcode.set(code, []);
      priceByProdcode.get(code).push(ph);
    }

    const detailsByTransno = new Map();
    for (const sd of detailData || []) {
      const tno = String(sd.transno || '');
      if (!detailsByTransno.has(tno)) detailsByTransno.set(tno, []);
      detailsByTransno.get(tno).push(sd);
    }

    const needle = salesState.search.trim().toLowerCase();
    const filteredRows = (saleData || []).filter((row) => {
      if (!needle) return true;
      return (
        String(row.transno || '').toLowerCase().includes(needle) ||
        String(row.custno || '').toLowerCase().includes(needle) ||
        String(row.empno || '').toLowerCase().includes(needle)
      );
    });

    const headers = [
      'TRANSNO',
      'SALESDATE',
      'CUSTNO',
      'EMPNO',
      'ITEMS',
      'TOTAL (PHP)',
      'STATUS',
      ...(showStamp ? ['STAMP'] : []),
      'ACTIONS',
    ];

    const ths = headers
      .map(
        (h) =>
          `<th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">${escapeHtml(h)}</th>`
      )
      .join('');

    const trs = filteredRows
      .map((row) => {
        const isDeleted = Boolean(row.is_deleted);
        const items = detailsByTransno.get(String(row.transno || '')) || [];
        let saleTotal = 0;
        for (const it of items) {
          const unitPrice = getPriceForProductOnDate(
            priceByProdcode.get(String(it.prodcode || '')) || [],
            row.salesdate
          );
          if (unitPrice !== null) saleTotal += Number(it.quantity || 0) * unitPrice;
        }

        const statusBadge = isDeleted
          ? '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#451A1A;color:#FCA5A5;">DELETED</span>'
          : '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#064E3B;color:#6EE7B7;">ACTIVE</span>';

        const actionButtons = [
          `<button type="button" class="sale-items-btn" data-transno="${escapeHtml(row.transno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #3B82F6;background:#172554;color:#BFDBFE;cursor:pointer;">Items</button>`,
        ];
        if (canDelete && !isDeleted) {
          actionButtons.push(
            `<button type="button" class="sale-delete-btn" data-transno="${escapeHtml(row.transno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Delete</button>`
          );
        }
        if (canRestore && isDeleted) {
          actionButtons.push(
            `<button type="button" class="sale-restore-btn" data-transno="${escapeHtml(row.transno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #065F46;background:#064E3B;color:#A7F3D0;cursor:pointer;">Restore</button>`
          );
        }

        return `
          <tr>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.transno)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.salesdate || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.custno || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.empno || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(items.length)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#A7F3D0;font-weight:500;">${escapeHtml(formatPhp(saleTotal))}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${statusBadge}</td>
            ${
              showStamp
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.stamp || '')}</td>`
                : ''
            }
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;"><div style="display:flex;gap:0.35rem;flex-wrap:wrap;">${actionButtons.join('')}</div></td>
          </tr>
        `;
      })
      .join('');

    wrapEl.innerHTML = `
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr>${ths}</tr></thead>
        <tbody>${trs || `<tr><td colspan="${headers.length}" style="padding:0.75rem;color:#9CA3AF;">No matching sales records found.</td></tr>`}</tbody>
      </table>
    `;

    const rowByTransno = new Map((saleData || []).map((r) => [String(r.transno), r]));

    document.getElementById('sale-search-input')?.addEventListener('input', (e) => {
      salesState.search = e.target.value;
      renderSalesModule();
    });
    document.getElementById('sale-status-filter')?.addEventListener('change', (e) => {
      salesState.lifecycle = e.target.value;
      renderSalesModule();
    });
    document.getElementById('sale-add-btn')?.addEventListener('click', () => {
      openNewSaleModal(custData || [], empData || [], prodData || [], priceByProdcode);
    });

    wrapEl.querySelectorAll('.sale-items-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = rowByTransno.get(btn.dataset.transno);
        if (rec) openSaleDetailsModal(rec, priceByProdcode);
      });
    });

    wrapEl.querySelectorAll('.sale-delete-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const transno = btn.dataset.transno;
        if (!window.confirm(`Soft-delete sale ${transno}?`)) return;
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: delErr } = await supabaseClient
          .from('sales')
          .update({ is_deleted: true, stamp: stampValue })
          .eq('transno', transno);

        if (delErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = delErr.message || 'Soft delete failed.';
          }
          showToast(delErr.message || 'Soft delete failed.', 'error');
          return;
        }

        await supabaseClient
          .from('salesdetail')
          .update({ is_deleted: true, stamp: stampValue })
          .eq('transno', transno);

        salesState.lastNotice = `Soft-deleted sale ${transno}.`;
        showToast(salesState.lastNotice, 'success');
        await refreshAllKpis();
        await renderSalesModule();
      });
    });

    wrapEl.querySelectorAll('.sale-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const transno = btn.dataset.transno;
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: resErr } = await supabaseClient
          .from('sales')
          .update({ is_deleted: false, stamp: stampValue })
          .eq('transno', transno);

        if (resErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = resErr.message || 'Restore failed.';
          }
          showToast(resErr.message || 'Restore failed.', 'error');
          return;
        }

        await supabaseClient
          .from('salesdetail')
          .update({ is_deleted: false, stamp: stampValue })
          .eq('transno', transno);

        salesState.lastNotice = `Restored sale ${transno}.`;
        showToast(salesState.lastNotice, 'success');
        await refreshAllKpis();
        await renderSalesModule();
      });
    });
  }

  // ---------------- REPORTS MODULE ----------------
  let reportState = {
    tableFilter: 'ALL',
    actionFilter: 'ALL',
  };

  async function renderReportsModule() {
    if (!supabaseClient) {
      panelDescription.textContent = 'Supabase client not initialized.';
      tableContainer.innerHTML = '';
      return;
    }

    panelDescription.textContent = 'Filter audit log entries by table or action and export CSV.';

    tableContainer.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:0.6rem;align-items:center;justify-content:space-between;margin-bottom:0.85rem;">
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
          <select id="rep-table-filter" style="padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;">
            <option value="ALL" ${reportState.tableFilter === 'ALL' ? 'selected' : ''}>All Tables</option>
            <option value="customer" ${reportState.tableFilter === 'customer' ? 'selected' : ''}>customer</option>
            <option value="product" ${reportState.tableFilter === 'product' ? 'selected' : ''}>product</option>
            <option value="pricehist" ${reportState.tableFilter === 'pricehist' ? 'selected' : ''}>pricehist</option>
            <option value="employee" ${reportState.tableFilter === 'employee' ? 'selected' : ''}>employee</option>
            <option value="sales" ${reportState.tableFilter === 'sales' ? 'selected' : ''}>sales</option>
            <option value="salesdetail" ${reportState.tableFilter === 'salesdetail' ? 'selected' : ''}>salesdetail</option>
          </select>
          <select id="rep-action-filter" style="padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;">
            <option value="ALL" ${reportState.actionFilter === 'ALL' ? 'selected' : ''}>All Actions</option>
            <option value="INSERT" ${reportState.actionFilter === 'INSERT' ? 'selected' : ''}>INSERT</option>
            <option value="UPDATE" ${reportState.actionFilter === 'UPDATE' ? 'selected' : ''}>UPDATE</option>
            <option value="SOFT_DELETE" ${reportState.actionFilter === 'SOFT_DELETE' ? 'selected' : ''}>SOFT_DELETE</option>
            <option value="RESTORE" ${reportState.actionFilter === 'RESTORE' ? 'selected' : ''}>RESTORE</option>
          </select>
        </div>
        <button type="button" id="rep-export-csv-btn" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #3B82F6;background:#172554;color:#BFDBFE;font-size:0.8rem;font-weight:500;cursor:pointer;">Export CSV</button>
      </div>
      <div id="rep-table-wrap"><p class="ledger-empty-copy">Loading report entries...</p></div>
    `;

    const wrapEl = document.getElementById('rep-table-wrap');
    let query = supabaseClient.from('audit_log').select('*').order('action_at', { ascending: false }).limit(100);
    if (reportState.tableFilter !== 'ALL') {
      query = query.eq('table_name', reportState.tableFilter);
    }
    if (reportState.actionFilter !== 'ALL') {
      query = query.eq('action', reportState.actionFilter);
    }

    const { data, error } = await query;
    if (error) {
      wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading report: ${escapeHtml(error.message)}</p>`;
      return;
    }

    const rows = data || [];
    renderTable(wrapEl, rows, MODULE_CONFIG.reports.columns, currentRole);

    document.getElementById('rep-table-filter')?.addEventListener('change', (e) => {
      reportState.tableFilter = e.target.value;
      renderReportsModule();
    });
    document.getElementById('rep-action-filter')?.addEventListener('change', (e) => {
      reportState.actionFilter = e.target.value;
      renderReportsModule();
    });
    document.getElementById('rep-export-csv-btn')?.addEventListener('click', () => {
      if (!rows.length) {
        showToast('No report rows to export.', 'error');
        return;
      }
      const cols = MODULE_CONFIG.reports.columns;
      const csvLines = [
        cols.join(','),
        ...rows.map((r) =>
          cols.map((c) => `"${String(r[c] ?? '').replaceAll('"', '""')}"`).join(',')
        ),
      ];
      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `hope-erp-report-${todayIsoDate()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Report CSV exported.', 'success');
    });
  }

  // ---------------- RIGHTS & USER MANAGEMENT ----------------
  function openRightsDialog(user, currentRights, modulesCatalog) {
    document.getElementById('rights-modal-overlay')?.remove();
    const selected = new Set(currentRights || []);

    const overlay = document.createElement('div');
    overlay.id = 'rights-modal-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:720px;max-height:88vh;overflow:auto;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    const moduleSectionsHtml = (modulesCatalog || [])
      .map((mod) => {
        const allChecked = mod.rights.every((r) => selected.has(r));
        const checkboxes = mod.rights
          .map((rightCode) => {
            const checked = selected.has(rightCode) ? 'checked' : '';
            return `
              <label style="display:flex;align-items:center;gap:0.45rem;font-size:0.8rem;color:#E5E7EB;background:#1B1E26;padding:0.4rem 0.6rem;border-radius:6px;border:1px solid #252832;">
                <input type="checkbox" class="right-cb" data-module="${escapeHtml(mod.key)}" value="${escapeHtml(rightCode)}" ${checked} />
                <span>${escapeHtml(rightCode)}</span>
              </label>
            `;
          })
          .join('');

        return `
          <div class="rights-module-box" data-module-box="${escapeHtml(mod.key)}" style="border:1px solid #252832;border-radius:8px;padding:0.85rem;margin-bottom:0.85rem;background:#111318;">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:0.5rem;margin-bottom:0.65rem;flex-wrap:wrap;">
              <label style="display:flex;align-items:center;gap:0.5rem;font-weight:600;font-size:0.9rem;color:#F9FAFB;">
                <input type="checkbox" class="mod-toggle-cb" data-module="${escapeHtml(mod.key)}" ${allChecked ? 'checked' : ''} />
                <span>${escapeHtml(mod.label)}</span>
              </label>
              <div style="display:flex;gap:0.4rem;">
                <button type="button" class="btn-mod-all" data-module="${escapeHtml(mod.key)}" style="padding:0.25rem 0.55rem;font-size:0.75rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">All</button>
                <button type="button" class="btn-mod-none" data-module="${escapeHtml(mod.key)}" style="padding:0.25rem 0.55rem;font-size:0.75rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">None</button>
              </div>
            </div>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:0.45rem;">
              ${checkboxes}
            </div>
          </div>
        `;
      })
      .join('');

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.9rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">Module Rights — ${escapeHtml(user.full_name)} (${escapeHtml(user.email)})</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">Role: ${escapeHtml(user.role)}. Changes are recorded in audit_log.</p>
        </div>
        <button type="button" id="rights-close-btn" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.3rem 0.65rem;cursor:pointer;">Close</button>
      </div>
      <div id="rights-modal-msg" style="font-size:0.8rem;margin-bottom:0.65rem;color:#FCA5A5;"></div>
      <div>${moduleSectionsHtml}</div>
      <div style="display:flex;justify-content:flex-end;gap:0.6rem;margin-top:1rem;">
        <button type="button" id="rights-cancel-btn" style="padding:0.5rem 0.9rem;border-radius:6px;border:1px solid #374151;background:transparent;color:#E5E7EB;cursor:pointer;">Cancel</button>
        <button type="button" id="rights-save-btn" class="btn-primary" style="padding:0.5rem 1rem;">Save Rights</button>
      </div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);

    function syncModuleCheckbox(modKey) {
      const modCbs = Array.from(modal.querySelectorAll(`.right-cb[data-module="${modKey}"]`));
      const modToggle = modal.querySelector(`.mod-toggle-cb[data-module="${modKey}"]`);
      if (modToggle && modCbs.length) {
        modToggle.checked = modCbs.every((cb) => cb.checked);
      }
    }

    modal.querySelectorAll('.mod-toggle-cb').forEach((toggle) => {
      toggle.addEventListener('change', () => {
        const modKey = toggle.dataset.module;
        modal.querySelectorAll(`.right-cb[data-module="${modKey}"]`).forEach((cb) => {
          cb.checked = toggle.checked;
        });
      });
    });

    modal.querySelectorAll('.btn-mod-all').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modKey = btn.dataset.module;
        modal.querySelectorAll(`.right-cb[data-module="${modKey}"]`).forEach((cb) => {
          cb.checked = true;
        });
        syncModuleCheckbox(modKey);
      });
    });

    modal.querySelectorAll('.btn-mod-none').forEach((btn) => {
      btn.addEventListener('click', () => {
        const modKey = btn.dataset.module;
        modal.querySelectorAll(`.right-cb[data-module="${modKey}"]`).forEach((cb) => {
          cb.checked = false;
        });
        syncModuleCheckbox(modKey);
      });
    });

    modal.querySelectorAll('.right-cb').forEach((cb) => {
      cb.addEventListener('change', () => syncModuleCheckbox(cb.dataset.module));
    });

    const closeModal = () => overlay.remove();
    modal.querySelector('#rights-close-btn').addEventListener('click', closeModal);
    modal.querySelector('#rights-cancel-btn').addEventListener('click', closeModal);

    modal.querySelector('#rights-save-btn').addEventListener('click', async () => {
      const checkedRights = Array.from(modal.querySelectorAll('.right-cb:checked')).map((cb) => cb.value);
      const msgEl = modal.querySelector('#rights-modal-msg');
      msgEl.style.color = '#9CA3AF';
      msgEl.textContent = 'Saving rights and writing audit log...';

      const resp = await fetch(`/api/admin/users/${user.user_id}/rights`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'x-actor-email': activeEmail,
        },
        body: JSON.stringify({ rights: checkedRights }),
      });
      const data = await resp.json();
      if (!resp.ok || !data.ok) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = data.error || 'Failed to update rights.';
        showToast(data.error || 'Failed to update rights.', 'error');
        return;
      }

      const confirmText = `Updated rights for ${user.email} (${checkedRights.length} assigned) and logged to audit_log.`;
      showToast(confirmText, 'success');
      closeModal();
      panelDescription.textContent = confirmText;
    });
  }

  async function renderUserManagement() {
    if (!permState.canManageUsers) {
      panelDescription.textContent = 'Access denied: User Management requires Admin or Superadmin role.';
      tableContainer.innerHTML = '';
      return;
    }

    tableContainer.innerHTML = '<p class="ledger-empty-copy">Loading operators...</p>';
    const resp = await fetch('/api/admin/users', {
      headers: { 'x-actor-email': activeEmail },
    });
    const data = await resp.json();
    if (!resp.ok || !data.ok) {
      tableContainer.innerHTML = `<p class="ledger-empty-copy">${escapeHtml(data.error || 'Unable to load users.')}</p>`;
      return;
    }

    const users = data.users || [];
    const catalog = data.catalog || [];
    const isSuperadmin = currentRole === 'superadmin';

    const roleLabels = {
      superadmin: 'Make Superadmin',
      admin: 'Make Admin',
      user: 'Make User',
    };

    const rowsHtml = users
      .map((u) => {
        const isBlocked = Boolean(u.blocked || u.status === 'blocked');
        const isPending = u.status === 'pending';

        const approveBtn =
          isSuperadmin && isPending
            ? `<button type="button" class="um-approve-btn" data-id="${u.user_id}" style="padding:0.25rem 0.5rem;font-size:0.75rem;border-radius:5px;border:1px solid #065F46;background:#064E3B;color:#A7F3D0;cursor:pointer;">Approve</button>`
            : '';

        const roleBtn = isSuperadmin
          ? ['superadmin', 'admin', 'user']
              .filter((r) => r !== u.role)
              .map(
                (targetRole) =>
                  `<button type="button" class="um-role-btn" data-id="${u.user_id}" data-role="${targetRole}" style="padding:0.25rem 0.5rem;font-size:0.75rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">${roleLabels[targetRole]}</button>`
              )
              .join('')
          : '';

        const blockBtn = `<button type="button" class="um-block-btn" data-id="${u.user_id}" data-blocked="${isBlocked ? '1' : '0'}" style="padding:0.25rem 0.5rem;font-size:0.75rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">${isBlocked ? 'Unblock' : 'Block'}</button>`;

        const editBtn = `<button type="button" class="um-edit-btn" data-id="${u.user_id}" data-name="${escapeHtml(u.full_name)}" style="padding:0.25rem 0.5rem;font-size:0.75rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Edit</button>`;

        const rightsBtn = `<button type="button" class="um-rights-btn" data-id="${u.user_id}" style="padding:0.25rem 0.5rem;font-size:0.75rem;border-radius:5px;border:1px solid #4B5563;background:#262B36;color:#E5E7EB;cursor:pointer;">Rights</button>`;

        return `
          <tr>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(u.full_name)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(u.email)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(u.role)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(u.status)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">
              <div style="display:flex;gap:0.35rem;flex-wrap:wrap;">
                ${approveBtn}
                ${roleBtn}
                ${blockBtn}
                ${editBtn}
                ${rightsBtn}
              </div>
            </td>
          </tr>
        `;
      })
      .join('');

    tableContainer.innerHTML = `
      <div id="um-feedback" style="font-size:0.8rem;margin-bottom:0.75rem;color:#6EE7B7;"></div>
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr>
            <th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">Name</th>
            <th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">Email</th>
            <th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">Role</th>
            <th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">Status</th>
            <th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">Actions</th>
          </tr>
        </thead>
        <tbody>${rowsHtml || '<tr><td colspan="5" style="padding:0.75rem;color:#9CA3AF;">No users found.</td></tr>'}</tbody>
      </table>
    `;

    const feedbackEl = document.getElementById('um-feedback');
    function setUmMsg(msg, isErr = false) {
      if (!feedbackEl) return;
      feedbackEl.style.color = isErr ? '#FCA5A5' : '#6EE7B7';
      feedbackEl.textContent = msg;
      if (msg) showToast(msg, isErr ? 'error' : 'success');
    }

    tableContainer.querySelectorAll('.um-approve-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await fetch(`/api/admin/users/${btn.dataset.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-actor-email': activeEmail },
          body: JSON.stringify({ status: 'active', blocked: false }),
        });
        const d = await r.json();
        if (!r.ok || !d.ok) return setUmMsg(d.error || 'Approve failed.', true);
        await renderUserManagement();
        setUmMsg('Pending user approved.');
      });
    });

    tableContainer.querySelectorAll('.um-role-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextRole = btn.dataset.role;
        if (!nextRole) return;
        const r = await fetch(`/api/admin/users/${btn.dataset.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-actor-email': activeEmail },
          body: JSON.stringify({ role: nextRole }),
        });
        const d = await r.json();
        if (!r.ok || !d.ok) return setUmMsg(d.error || 'Role update failed.', true);
        await renderUserManagement();
        setUmMsg(`Updated role to ${nextRole}.`);
      });
    });

    tableContainer.querySelectorAll('.um-block-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const nextBlocked = btn.dataset.blocked !== '1';
        const r = await fetch(`/api/admin/users/${btn.dataset.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-actor-email': activeEmail },
          body: JSON.stringify({ blocked: nextBlocked }),
        });
        const d = await r.json();
        if (!r.ok || !d.ok) return setUmMsg(d.error || 'Block/unblock failed.', true);
        await renderUserManagement();
        setUmMsg(nextBlocked ? 'User blocked.' : 'User unblocked.');
      });
    });

    tableContainer.querySelectorAll('.um-edit-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const updatedName = window.prompt('Update operator full name:', btn.dataset.name || '');
        if (!updatedName || !updatedName.trim()) return;
        const r = await fetch(`/api/admin/users/${btn.dataset.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json', 'x-actor-email': activeEmail },
          body: JSON.stringify({ full_name: updatedName.trim() }),
        });
        const d = await r.json();
        if (!r.ok || !d.ok) return setUmMsg(d.error || 'Edit failed.', true);
        await renderUserManagement();
        setUmMsg('User updated.');
      });
    });

    tableContainer.querySelectorAll('.um-rights-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const r = await fetch(`/api/admin/users/${btn.dataset.id}/rights`, {
          headers: { 'x-actor-email': activeEmail },
        });
        const d = await r.json();
        if (!r.ok || !d.ok) return setUmMsg(d.error || 'Could not open rights dialog.', true);
        openRightsDialog(d.user, d.rights, d.modules || catalog);
      });
    });
  }

  async function loadModuleRows(moduleKey) {
    if (moduleKey === 'users') {
      await renderUserManagement();
      return;
    }
    if (moduleKey === 'customers') {
      await renderCustomerModule();
      return;
    }
    if (moduleKey === 'products') {
      await renderProductModule();
      return;
    }
    if (moduleKey === 'employees') {
      await renderEmployeeModule();
      return;
    }
    if (moduleKey === 'sales') {
      await renderSalesModule();
      return;
    }
    if (moduleKey === 'reports') {
      await renderReportsModule();
      return;
    }

    const cfg = MODULE_CONFIG[moduleKey] || MODULE_CONFIG.overview;

    if (moduleKey === 'overview' && currentRole === 'user') {
      if (panelHeading) panelHeading.textContent = 'Workspace Summary';
      if (panelTag) panelTag.textContent = 'USER_VIEW';
      panelDescription.textContent = 'Select a permitted module from the sidebar to view active records.';
      tableContainer.innerHTML = '';
      return;
    }

    if (!supabaseClient) {
      panelDescription.textContent = `${cfg.desc} (Supabase client not initialized.)`;
      tableContainer.innerHTML = '';
      return;
    }

    tableContainer.innerHTML = '<p class="ledger-empty-copy">Querying Supabase PostgreSQL...</p>';
    const { data, error } = await supabaseClient.from(cfg.source).select('*').limit(25);

    if (error) {
      panelDescription.textContent = `${cfg.desc} Note: ${error.message}`;
      tableContainer.innerHTML = '';
      return;
    }

    panelDescription.textContent = cfg.desc;
    renderTable(tableContainer, data, cfg.columns, currentRole);
  }

  await refreshAllKpis();
  await loadModuleRows('overview');

  Array.from(document.querySelectorAll('.sidebar-link')).forEach((btn) => {
    btn.addEventListener('click', async () => {
      const key = btn.dataset.module;
      const cfg = MODULE_CONFIG[key] || MODULE_CONFIG.overview;

      Array.from(document.querySelectorAll('.sidebar-link')).forEach((b) =>
        b.classList.toggle('active', b === btn)
      );
      if (moduleTitle) moduleTitle.innerHTML = cfg.title;
      if (panelHeading) panelHeading.textContent = cfg.panel;
      if (panelTag) panelTag.textContent = cfg.tag;
      window.dispatchEvent(new CustomEvent('hope:module-changed', { detail: { module: key } }));
      await loadModuleRows(key);
    });
  });

  if (signoutBtn) {
    signoutBtn.addEventListener('click', async () => {
      if (supabaseClient) {
        await supabaseClient.auth.signOut();
      }
      window.location.href = '../../index.html';
    });
  }
});