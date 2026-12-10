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
    desc: 'Manage SKUs, view current unit price, inspect or add/edit/delete price history by effective date, and soft-delete or restore products.',
    source: 'product',
    columns: ['prodcode', 'description', 'unit', 'current_price', 'is_deleted', 'stamp'],
  },
  employees: {
    title: 'Employee <em>Registries.</em>',
    panel: 'Personnel, Departments, Jobs & Job History',
    tag: 'EMPLOYEE',
    desc: 'Manage employees, departments, jobs, job history/salaries, and lifecycle actions.',
    source: 'employee',
    columns: ['empno', 'lastname', 'firstname', 'gender', 'birthdate', 'hiredate', 'sepdate', 'is_deleted', 'stamp'],
  },
  sales: {
    title: 'Sales <em>Ledgers.</em>',
    panel: 'Transaction Headers, Line Items, Payments & Balances',
    tag: 'SALES_LEDGER',
    desc: 'Create sales transactions, manage line items, record payments, inspect balances, and soft-delete or restore records.',
    source: 'sales',
    columns: ['transno', 'salesdate', 'custno', 'empno', 'is_deleted', 'stamp'],
  },
  reports: {
    title: 'Operational <em>Reports.</em>',
    panel: 'Business Reports, Print/PDF & Audit Ledger',
    tag: 'REPORTS',
    desc: 'Run operational reports with date range and Top N filters, export CSV, or print/save as PDF.',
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

function sanitizeCsvCell(value) {
  const str = String(value ?? '');
  const safeStr = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safeStr.replaceAll('"', '""')}"`;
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

function formatTimestampDisplay(raw) {
  if (!raw) return '—';
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return String(raw);
  return dt.toLocaleString('en-PH', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

function todayIsoDate() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const map = Object.fromEntries(parts.map((p) => [p.type, p.value]));
  return `${map.year}-${map.month}-${map.day}`;
}

function debounce(fn, delayMs = 220) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delayMs);
  };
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

function renderTable(container, rows, columns, role = 'user', maxRows = 50) {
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
    .slice(0, maxRows)
    .map((row) => {
      const tds = visibleColumns
        .map((col) => {
          const val = col === 'action_at' ? formatTimestampDisplay(row[col]) : row[col];
          return `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(val)}</td>`;
        })
        .join('');
      return `<tr>${tds}</tr>`;
    })
    .join('');

  container.innerHTML = `
    <div style="overflow-x:auto;">
      <table style="width:100%;border-collapse:collapse;">
        <thead><tr>${ths}</tr></thead>
        <tbody>${trs}</tbody>
      </table>
    </div>
  `;
}

async function fetchCount(client, table) {
  if (!client) return '--';
  const { count, error } = await client.from(table).select('*', { count: 'exact', head: true });
  if (error) return '0';
  return count ?? 0;
}

async function safeSelectTable(client, table, queryFn = null) {
  if (!client) return { data: [], error: null };
  try {
    let q = client.from(table).select('*');
    if (typeof queryFn === 'function') q = queryFn(q);
    const res = await q;
    if (res.error) return { data: [], error: res.error };
    return { data: res.data || [], error: null };
  } catch (err) {
    return { data: [], error: err };
  }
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

  let permissionFetchError = null;
  try {
    const res = await fetch('/api/admin/session-permissions', {
      headers: { 'x-actor-email': activeEmail },
    });
    if (res.ok) {
      permState = await res.json();
    } else {
      permissionFetchError = `Permission check failed (${res.status}).`;
    }
  } catch (err) {
    permissionFetchError = err?.message || 'Unable to reach session permissions service.';
  }

  if (permissionFetchError) {
    showToast(permissionFetchError, 'error');
  }

  const currentRole = normalizeRole(permState.role);
  const userRightsSet = new Set((permState.rights || []).map((r) => String(r).trim().toLowerCase()));

  function hasModuleRight(modulePrefixes, action) {
    if (currentRole === 'superadmin') return true;
    if (!userRightsSet.size) return false;
    const prefixes = Array.isArray(modulePrefixes) ? modulePrefixes : [modulePrefixes];
    return prefixes.some(
      (prefix) =>
        userRightsSet.has(`${prefix}.${action}`) || userRightsSet.has(`${prefix}.*`)
    );
  }

  function hasExplicitOrGrantedRight(candidates) {
    if (currentRole === 'superadmin') return true;
    if (!userRightsSet.size) return false;
    return candidates.some((code) => userRightsSet.has(String(code).toLowerCase()));
  }

  const hasCustomerRight = (action) => hasModuleRight(['customers', 'customer'], action);
  const hasProductRight = (action) => hasModuleRight(['products', 'product'], action);
  const hasPriceRight = (action) => hasModuleRight(['prices', 'price'], action);
  const hasEmployeeRight = (action) => hasModuleRight(['employees', 'employee', 'hr'], action);
  const hasJobHistoryRight = () =>
    hasExplicitOrGrantedRight([
      'jobhistory.view',
      'jobhistory.add',
      'jobhistory.edit',
      'jobhistory.delete',
      'jobhistory.*',
      'hr.view_job_history',
      'employees.view_job_history',
      'employee.view_job_history',
      'hr.job_history.view',
    ]);
  const hasSalesRight = (action) => hasModuleRight(['sales', 'sale'], action);
  const hasPaymentRight = (action) => hasModuleRight(['payments', 'payment'], action);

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

  let renderToken = 0;
  function nextRenderToken() {
    renderToken += 1;
    return renderToken;
  }

  function applyStampIfAllowed(payload, stampValue) {
    if (canViewStampForRole(currentRole)) {
      return { ...payload, stamp: stampValue };
    }
    return payload;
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
          .update(applyStampIfAllowed({ custname, address, payterm }, stampValue))
          .eq('custno', existingCustomer.custno);
        opError = error;
      } else {
        const { error } = await supabaseClient.from('customer').insert(
          applyStampIfAllowed({ custno, custname, address, payterm, is_deleted: false }, stampValue)
        );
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
      await renderCustomerRows();
    });
  }

  async function renderCustomerRows() {
    const token = nextRenderToken();
    const wrapEl = document.getElementById('cust-table-wrap');
    const statusEl = document.getElementById('cust-action-status');
    if (!wrapEl) return;

    const canEdit = hasCustomerRight('edit');
    const canDelete = hasCustomerRight('delete');
    const canRestore = hasCustomerRight('restore');
    const showStamp = canViewStampForRole(currentRole);

    if (statusEl) {
      statusEl.style.color = '#6EE7B7';
      statusEl.textContent = customerState.lastNotice;
    }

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
    if (token !== renderToken) return;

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
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;white-space:nowrap;"><div style="display:inline-flex;align-items:center;gap:0.35rem;flex-wrap:nowrap;">${actionButtons.join('') || '<span style="color:#6B7280;font-size:0.75rem;">—</span>'}</div></td>`
                : ''
            }
          </tr>
        `;
      })
      .join('');

    wrapEl.innerHTML = `
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;">
          <thead><tr>${ths}</tr></thead>
          <tbody>${trs || `<tr><td colspan="${headers.length}" style="padding:0.75rem;color:#9CA3AF;">No matching customer records found.</td></tr>`}</tbody>
        </table>
      </div>
    `;

    const rowByCustno = new Map((data || []).map((r) => [String(r.custno), r]));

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
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: delErr } = await supabaseClient
          .from('customer')
          .update(applyStampIfAllowed({ is_deleted: true }, stampValue))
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
        await renderCustomerRows();
      });
    });

    wrapEl.querySelectorAll('.cust-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const custno = btn.dataset.custno;
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: resErr } = await supabaseClient
          .from('customer')
          .update(applyStampIfAllowed({ is_deleted: false }, stampValue))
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
        await renderCustomerRows();
      });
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
    panelDescription.textContent = MODULE_CONFIG.customers.desc;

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

    const debouncedSearch = debounce(() => renderCustomerRows(), 220);
    document.getElementById('cust-search-input')?.addEventListener('input', (e) => {
      customerState.search = e.target.value;
      debouncedSearch();
    });
    document.getElementById('cust-term-filter')?.addEventListener('change', (e) => {
      customerState.payterm = e.target.value;
      renderCustomerRows();
    });
    document.getElementById('cust-status-filter')?.addEventListener('change', (e) => {
      customerState.lifecycle = e.target.value;
      renderCustomerRows();
    });
    document.getElementById('cust-add-btn')?.addEventListener('click', () => openCustomerFormModal(null));

    await renderCustomerRows();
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

      if (isEdit) {
        const { error } = await supabaseClient
          .from('product')
          .update(applyStampIfAllowed({ description, unit }, stampValue))
          .eq('prodcode', existingProduct.prodcode);

        if (error) {
          msgEl.style.color = '#FCA5A5';
          msgEl.textContent = error.message || 'Failed to update product.';
          submitBtn.disabled = false;
          return;
        }

        productState.lastNotice = `Updated product ${prodcode}.`;
        showToast(productState.lastNotice, 'success');
        closeModal();
        await refreshAllKpis();
        await renderProductRows();
        return;
      }

      const { error: prodErr } = await supabaseClient.from('product').insert(
        applyStampIfAllowed({ prodcode, description, unit, is_deleted: false }, stampValue)
      );

      if (prodErr) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = prodErr.message || 'Failed to create product.';
        submitBtn.disabled = false;
        return;
      }

      const priceInput = modal.querySelector('#prod-input-price')?.value;
      const effDateInput = modal.querySelector('#prod-input-effdate')?.value || todayIsoDate();
      if (priceInput !== undefined && priceInput !== '') {
        const parsedPrice = Number(priceInput);
        if (!Number.isNaN(parsedPrice) && parsedPrice >= 0) {
          const { error: priceErr } = await supabaseClient.from('pricehist').insert(
            applyStampIfAllowed(
              { prodcode, effdate: effDateInput, unitprice: parsedPrice, is_deleted: false },
              stampValue
            )
          );
          if (priceErr) {
            productState.lastNotice = `Created product ${prodcode}, but initial price failed: ${priceErr.message}`;
            showToast(productState.lastNotice, 'error');
            closeModal();
            await refreshAllKpis();
            await renderProductRows();
            return;
          }
        }
      }

      productState.lastNotice = `Created product ${prodcode}.`;
      showToast(productState.lastNotice, 'success');
      closeModal();
      await refreshAllKpis();
      await renderProductRows();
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
      'width:100%;max-width:720px;max-height:86vh;overflow:auto;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    const canAddPrice = hasPriceRight('add') && !productRow.is_deleted;
    const canEditPrice = hasPriceRight('edit');
    const canDeletePrice = hasPriceRight('delete');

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
        .eq('is_deleted', false)
        .order('effdate', { ascending: false });

      if (error) {
        listWrap.innerHTML = `<p class="ledger-empty-copy">Error loading price history: ${escapeHtml(error.message)}</p>`;
        return;
      }

      const rows = data || [];
      const currentEntry = resolveCurrentPriceEntry(rows);
      const showStamp = canViewStampForRole(currentRole);
      const showPhActions = canEditPrice || canDeletePrice;

      if (!rows.length) {
        listWrap.innerHTML = '<p class="ledger-empty-copy">No active price history entries recorded for this product yet.</p>';
        return;
      }

      const ths = [
        'EFFDATE',
        'UNITPRICE',
        'CURRENT',
        ...(showStamp ? ['STAMP'] : []),
        ...(showPhActions ? ['ACTIONS'] : []),
      ]
        .map(
          (h) =>
            `<th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">${escapeHtml(h)}</th>`
        )
        .join('');

      const trs = rows
        .map((r, idx) => {
          const isCurrent =
            currentEntry &&
            String(currentEntry.effdate) === String(r.effdate) &&
            Number(currentEntry.unitprice) === Number(r.unitprice);

          const rowKey = r.pricehist_id ?? r.id ?? `${r.prodcode}__${r.effdate}__${idx}`;
          const btns = [];
          if (canEditPrice) {
            btns.push(
              `<button type="button" class="ph-edit-btn" data-key="${escapeHtml(rowKey)}" style="padding:0.22rem 0.45rem;font-size:0.72rem;border-radius:4px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Edit</button>`
            );
          }
          if (canDeletePrice) {
            btns.push(
              `<button type="button" class="ph-del-btn" data-key="${escapeHtml(rowKey)}" style="padding:0.22rem 0.45rem;font-size:0.72rem;border-radius:4px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Delete</button>`
            );
          }

          return `
            <tr>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(r.effdate)}</td>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;font-weight:500;">${escapeHtml(formatPhp(r.unitprice))}</td>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.75rem;">${
                isCurrent
                  ? '<span style="padding:0.12rem 0.4rem;border-radius:4px;background:#064E3B;color:#6EE7B7;">CURRENT</span>'
                  : '<span style="color:#6B7280;">—</span>'
              }</td>
              ${
                showStamp
                  ? `<td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.78rem;color:#9CA3AF;">${escapeHtml(r.stamp || '')}</td>`
                  : ''
              }
              ${
                showPhActions
                  ? `<td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;white-space:nowrap;"><div style="display:inline-flex;align-items:center;gap:0.3rem;flex-wrap:nowrap;">${btns.join('')}</div></td>`
                  : ''
              }
            </tr>
          `;
        })
        .join('');

      listWrap.innerHTML = `
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;">
            <thead><tr>${ths}</tr></thead>
            <tbody>${trs}</tbody>
          </table>
        </div>
      `;

      const rowMap = new Map();
      rows.forEach((r, idx) => {
        const k = r.pricehist_id ?? r.id ?? `${r.prodcode}__${r.effdate}__${idx}`;
        rowMap.set(String(k), r);
      });

      function matchPriceRowQuery(q, rec) {
        if (rec.pricehist_id !== undefined && rec.pricehist_id !== null) {
          return q.eq('pricehist_id', rec.pricehist_id);
        }
        if (rec.id !== undefined && rec.id !== null) {
          return q.eq('id', rec.id);
        }
        return q.eq('prodcode', rec.prodcode).eq('effdate', rec.effdate);
      }

      listWrap.querySelectorAll('.ph-edit-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const rec = rowMap.get(btn.dataset.key);
          if (!rec) return;
          const nextPriceStr = window.prompt(
            `Update unit price (PHP) for ${rec.prodcode} effective ${rec.effdate}:`,
            String(rec.unitprice ?? '')
          );
          if (nextPriceStr === null) return;
          const nextPrice = Number(nextPriceStr);
          if (Number.isNaN(nextPrice) || nextPrice < 0) {
            msgEl.style.color = '#FCA5A5';
            msgEl.textContent = 'Invalid unit price.';
            return;
          }
          const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
          const { error: updErr } = await matchPriceRowQuery(
            supabaseClient.from('pricehist').update(applyStampIfAllowed({ unitprice: nextPrice }, stampValue)),
            rec
          );
          if (updErr) {
            msgEl.style.color = '#FCA5A5';
            msgEl.textContent = updErr.message || 'Failed to update price entry.';
            return;
          }
          msgEl.style.color = '#6EE7B7';
          msgEl.textContent = `Updated price (${rec.effdate}) to ${formatPhp(nextPrice)}.`;
          showToast('Price history entry updated.', 'success');
          await loadHistoryRows();
          await renderProductRows();
        });
      });

      listWrap.querySelectorAll('.ph-del-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const rec = rowMap.get(btn.dataset.key);
          if (!rec) return;
          if (!window.confirm(`Delete price history entry effective ${rec.effdate}?`)) return;
          const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
          const { error: delErr } = await matchPriceRowQuery(
            supabaseClient.from('pricehist').update(applyStampIfAllowed({ is_deleted: true }, stampValue)),
            rec
          );
          if (delErr) {
            msgEl.style.color = '#FCA5A5';
            msgEl.textContent = delErr.message || 'Failed to delete price entry.';
            return;
          }
          msgEl.style.color = '#6EE7B7';
          msgEl.textContent = `Deleted price entry effective ${rec.effdate}.`;
          showToast('Price history entry deleted.', 'success');
          await loadHistoryRows();
          await renderProductRows();
        });
      });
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
      const { error } = await supabaseClient.from('pricehist').insert(
        applyStampIfAllowed(
          { prodcode: productRow.prodcode, effdate, unitprice, is_deleted: false },
          stampValue
        )
      );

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
      await renderProductRows();
    });
  }

  async function renderProductRows() {
    const token = nextRenderToken();
    const wrapEl = document.getElementById('prod-table-wrap');
    const statusEl = document.getElementById('prod-action-status');
    if (!wrapEl) return;

    const canEdit = hasProductRight('edit');
    const canDelete = hasProductRight('delete');
    const canRestore = hasProductRight('restore');
    const canViewPrice = hasPriceRight('view');
    const showStamp = canViewStampForRole(currentRole);

    if (statusEl) {
      statusEl.style.color = '#6EE7B7';
      statusEl.textContent = productState.lastNotice;
    }

    let prodQuery = supabaseClient.from('product').select('*').order('prodcode', { ascending: true }).limit(150);
    if (productState.lifecycle === 'active') {
      prodQuery = prodQuery.eq('is_deleted', false);
    } else if (productState.lifecycle === 'deleted') {
      prodQuery = prodQuery.eq('is_deleted', true);
    }

    const [{ data: prodData, error: prodErr }, { data: priceData, error: priceErr }] = await Promise.all([
      prodQuery,
      canViewPrice
        ? supabaseClient
            .from('pricehist')
            .select('*')
            .eq('is_deleted', false)
            .order('effdate', { ascending: false })
            .limit(1000)
        : Promise.resolve({ data: [], error: null }),
    ]);

    if (token !== renderToken) return;

    if (prodErr) {
      wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading products: ${escapeHtml(prodErr.message)}</p>`;
      return;
    }

    if (priceErr) {
      showToast(`Price history query warning: ${priceErr.message}`, 'error');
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
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;white-space:nowrap;"><div style="display:inline-flex;align-items:center;gap:0.35rem;flex-wrap:nowrap;">${actionButtons.join('') || '<span style="color:#6B7280;font-size:0.75rem;">—</span>'}</div></td>`
                : ''
            }
          </tr>
        `;
      })
      .join('');

    wrapEl.innerHTML = `
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;">
          <thead><tr>${ths}</tr></thead>
          <tbody>${trs || `<tr><td colspan="${headers.length}" style="padding:0.75rem;color:#9CA3AF;">No matching product records found.</td></tr>`}</tbody>
        </table>
      </div>
    `;

    const rowByProdcode = new Map((prodData || []).map((r) => [String(r.prodcode), r]));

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
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: delErr } = await supabaseClient
          .from('product')
          .update(applyStampIfAllowed({ is_deleted: true }, stampValue))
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
        await renderProductRows();
      });
    });

    wrapEl.querySelectorAll('.prod-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const prodcode = btn.dataset.prodcode;
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: resErr } = await supabaseClient
          .from('product')
          .update(applyStampIfAllowed({ is_deleted: false }, stampValue))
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
        await renderProductRows();
      });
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
    panelDescription.textContent = MODULE_CONFIG.products.desc;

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

    const debouncedFilter = debounce(() => renderProductRows(), 220);
    document.getElementById('prod-search-input')?.addEventListener('input', (e) => {
      productState.search = e.target.value;
      debouncedFilter();
    });
    document.getElementById('prod-unit-filter')?.addEventListener('input', (e) => {
      productState.unit = e.target.value || 'ALL';
      debouncedFilter();
    });
    document.getElementById('prod-status-filter')?.addEventListener('change', (e) => {
      productState.lifecycle = e.target.value;
      renderProductRows();
    });
    document.getElementById('prod-add-btn')?.addEventListener('click', () => openProductFormModal(null));

    await renderProductRows();
  }

  // ---------------- HR MODULE: EMPLOYEES, DEPARTMENTS, JOBS & JOB HISTORY ----------------
  let employeeState = {
    tab: 'employees',
    search: '',
    gender: 'ALL',
    lifecycle: 'active',
    lastNotice: '',
  };

  async function openEmployeeJobHistoryModal(empRow, deptList, jobList) {
    const canViewJh = hasJobHistoryRight();
    const canEditJh =
      canViewJh &&
      (hasExplicitOrGrantedRight(['jobhistory.add', 'jobhistory.edit', 'jobhistory.delete', 'jobhistory.*']) ||
        hasEmployeeRight('edit') ||
        hasEmployeeRight('add'));

    document.getElementById('jobhistory-modal-overlay')?.remove();

    const overlay = document.createElement('div');
    overlay.id = 'jobhistory-modal-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:740px;max-height:88vh;overflow:auto;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    const deptOpts = (deptList || [])
      .map((d) => {
        const code = d.deptcode ?? d.deptno ?? d.id ?? '';
        const name = d.deptname ?? d.department_name ?? d.name ?? code;
        return `<option value="${escapeHtml(code)}">${escapeHtml(code)} — ${escapeHtml(name)}</option>`;
      })
      .join('');

    const jobOpts = (jobList || [])
      .map((j) => {
        const code = j.jobcode ?? j.jobno ?? j.id ?? '';
        const title = j.jobtitle ?? j.job_title ?? j.title ?? code;
        return `<option value="${escapeHtml(code)}">${escapeHtml(code)} — ${escapeHtml(title)}</option>`;
      })
      .join('');

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.9rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">Employee Profile & Job Timeline — ${escapeHtml(empRow.empno)}</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">${escapeHtml(`${empRow.lastname || ''}, ${empRow.firstname || ''}`)} · Hired: ${escapeHtml(empRow.hiredate || '—')} · Separated: ${escapeHtml(empRow.sepdate || 'Active')}</p>
        </div>
        <button type="button" id="jh-modal-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      <div id="jh-msg" style="font-size:0.8rem;min-height:18px;margin-bottom:0.5rem;color:#6EE7B7;"></div>
      <div id="jh-body"><p class="ledger-empty-copy">Loading job history...</p></div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    modal.querySelector('#jh-modal-close').addEventListener('click', () => overlay.remove());

    const msgEl = modal.querySelector('#jh-msg');
    const bodyEl = modal.querySelector('#jh-body');

    if (!canViewJh) {
      bodyEl.innerHTML =
        '<p class="ledger-empty-copy">Job history and salary details are restricted (missing jobhistory.view right).</p>';
      return;
    }

    async function loadJobHistory() {
      const { data, error } = await safeSelectTable(supabaseClient, 'jobhistory', (q) =>
        q.eq('empno', empRow.empno).eq('is_deleted', false).order('effdate', { ascending: false })
      );

      if (error) {
        bodyEl.innerHTML = `<p class="ledger-empty-copy">Unable to load job history: ${escapeHtml(error.message)}</p>`;
        return;
      }

      const activeRows = data || [];

      const addFormHtml = canEditJh
        ? `
        <form id="jh-add-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:0.5rem;align-items:end;background:#0F1117;border:1px solid #23252C;border-radius:8px;padding:0.7rem;margin-bottom:0.9rem;">
          <div>
            <label style="display:block;font-size:0.72rem;color:#9CA3AF;margin-bottom:0.2rem;">Effective Date *</label>
            <input type="date" id="jh-effdate" required value="${todayIsoDate()}" style="width:100%;box-sizing:border-box;padding:0.38rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.78rem;" />
          </div>
          <div>
            <label style="display:block;font-size:0.72rem;color:#9CA3AF;margin-bottom:0.2rem;">Department</label>
            <select id="jh-dept" style="width:100%;box-sizing:border-box;padding:0.38rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.78rem;">
              <option value="">— None —</option>
              ${deptOpts}
            </select>
          </div>
          <div>
            <label style="display:block;font-size:0.72rem;color:#9CA3AF;margin-bottom:0.2rem;">Job / Position</label>
            <select id="jh-job" style="width:100%;box-sizing:border-box;padding:0.38rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.78rem;">
              <option value="">— None —</option>
              ${jobOpts}
            </select>
          </div>
          <div>
            <label style="display:block;font-size:0.72rem;color:#9CA3AF;margin-bottom:0.2rem;">Salary (PHP)</label>
            <input type="number" step="0.01" min="0" id="jh-salary" placeholder="0.00" style="width:100%;box-sizing:border-box;padding:0.38rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.78rem;" />
          </div>
          <button type="submit" style="padding:0.42rem 0.7rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.78rem;font-weight:500;cursor:pointer;">+ Add Entry</button>
        </form>
      `
        : '';

      const rowsHtml = activeRows
        .map((r, idx) => {
          const deptVal = r.deptcode ?? r.deptno ?? '';
          const jobVal = r.jobcode ?? r.jobno ?? '';
          const salVal = r.salary ?? r.payrate ?? null;
          const key = r.jobhistory_id ?? r.jobhist_id ?? r.id ?? `${r.empno}__${r.effdate}__${idx}`;
          return `
            <tr>
              <td style="padding:0.48rem 0.65rem;border-bottom:1px solid #181A20;font-size:0.8rem;color:#E5E7EB;">${escapeHtml(r.effdate || '')}</td>
              <td style="padding:0.48rem 0.65rem;border-bottom:1px solid #181A20;font-size:0.8rem;color:#E5E7EB;">${escapeHtml(deptVal || '—')}</td>
              <td style="padding:0.48rem 0.65rem;border-bottom:1px solid #181A20;font-size:0.8rem;color:#E5E7EB;">${escapeHtml(jobVal || '—')}</td>
              <td style="padding:0.48rem 0.65rem;border-bottom:1px solid #181A20;font-size:0.8rem;color:#A7F3D0;font-weight:500;">${escapeHtml(salVal !== null && salVal !== undefined ? formatPhp(salVal) : '—')}</td>
              ${
                canEditJh
                  ? `<td style="padding:0.48rem 0.65rem;border-bottom:1px solid #181A20;white-space:nowrap;"><div style="display:inline-flex;align-items:center;gap:0.3rem;flex-wrap:nowrap;">
                      <button type="button" class="jh-edit-btn" data-key="${escapeHtml(key)}" style="padding:0.2rem 0.45rem;font-size:0.72rem;border-radius:4px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Edit</button>
                      <button type="button" class="jh-del-btn" data-key="${escapeHtml(key)}" style="padding:0.2rem 0.45rem;font-size:0.72rem;border-radius:4px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Delete</button>
                    </div></td>`
                  : ''
              }
            </tr>
          `;
        })
        .join('');

      bodyEl.innerHTML = `
        ${addFormHtml}
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="text-align:left;padding:0.48rem 0.65rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.73rem;text-transform:uppercase;">EFFDATE</th>
                <th style="text-align:left;padding:0.48rem 0.65rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.73rem;text-transform:uppercase;">DEPT</th>
                <th style="text-align:left;padding:0.48rem 0.65rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.73rem;text-transform:uppercase;">JOB</th>
                <th style="text-align:left;padding:0.48rem 0.65rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.73rem;text-transform:uppercase;">SALARY</th>
                ${canEditJh ? '<th style="text-align:left;padding:0.48rem 0.65rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.73rem;text-transform:uppercase;">ACTIONS</th>' : ''}
              </tr>
            </thead>
            <tbody>${rowsHtml || '<tr><td colspan="5" style="padding:0.7rem;color:#9CA3AF;">No job history entries found.</td></tr>'}</tbody>
          </table>
        </div>
      `;

      const rowMap = new Map();
      activeRows.forEach((r, idx) => {
        const k = r.jobhistory_id ?? r.jobhist_id ?? r.id ?? `${r.empno}__${r.effdate}__${idx}`;
        rowMap.set(String(k), r);
      });

      function matchJhQuery(q, rec) {
        if (rec.jobhistory_id !== undefined && rec.jobhistory_id !== null) return q.eq('jobhistory_id', rec.jobhistory_id);
        if (rec.jobhist_id !== undefined && rec.jobhist_id !== null) return q.eq('jobhist_id', rec.jobhist_id);
        if (rec.id !== undefined && rec.id !== null) return q.eq('id', rec.id);
        if (rec.jobcode) return q.eq('empno', rec.empno).eq('jobcode', rec.jobcode).eq('effdate', rec.effdate);
        return q.eq('empno', rec.empno).eq('effdate', rec.effdate);
      }

      bodyEl.querySelector('#jh-add-form')?.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const effdate = bodyEl.querySelector('#jh-effdate').value;
        const deptVal = bodyEl.querySelector('#jh-dept').value || null;
        const jobVal = bodyEl.querySelector('#jh-job').value || null;
        const salRaw = bodyEl.querySelector('#jh-salary').value;
        const salary = salRaw !== '' ? Number(salRaw) : null;

        if (!effdate) return;
        const duplicateEff = activeRows.some(
          (r) => String(r.effdate) === String(effdate) && String(r.jobcode || '') === String(jobVal || '')
        );
        if (duplicateEff) {
          msgEl.style.color = '#FCA5A5';
          msgEl.textContent = `Duplicate job history entry (${effdate}) is not allowed for this employee.`;
          return;
        }

        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: insErr } = await supabaseClient.from('jobhistory').insert(
          applyStampIfAllowed(
            { empno: empRow.empno, effdate, deptcode: deptVal, jobcode: jobVal, salary, is_deleted: false },
            stampValue
          )
        );

        if (insErr) {
          msgEl.style.color = '#FCA5A5';
          msgEl.textContent = insErr.message || 'Failed to add job history entry.';
          return;
        }

        msgEl.style.color = '#6EE7B7';
        msgEl.textContent = `Added job history effective ${effdate}.`;
        showToast('Job history entry added.', 'success');
        await loadJobHistory();
        await renderEmployeeRows();
      });

      bodyEl.querySelectorAll('.jh-edit-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const rec = rowMap.get(btn.dataset.key);
          if (!rec) return;
          const nextSalStr = window.prompt('Update salary (PHP):', String(rec.salary ?? ''));
          if (nextSalStr === null) return;
          const nextSal = nextSalStr === '' ? null : Number(nextSalStr);
          if (nextSal !== null && (Number.isNaN(nextSal) || nextSal < 0)) {
            msgEl.style.color = '#FCA5A5';
            msgEl.textContent = 'Invalid salary value.';
            return;
          }
          const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
          const { error: updErr } = await matchJhQuery(
            supabaseClient.from('jobhistory').update(applyStampIfAllowed({ salary: nextSal }, stampValue)),
            rec
          );
          if (updErr) {
            msgEl.style.color = '#FCA5A5';
            msgEl.textContent = updErr.message || 'Failed to update job history.';
            return;
          }
          msgEl.style.color = '#6EE7B7';
          msgEl.textContent = `Updated job history (${rec.effdate}).`;
          showToast('Job history entry updated.', 'success');
          await loadJobHistory();
          await renderEmployeeRows();
        });
      });

      bodyEl.querySelectorAll('.jh-del-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const rec = rowMap.get(btn.dataset.key);
          if (!rec) return;
          if (!window.confirm(`Delete job history entry effective ${rec.effdate}?`)) return;
          const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
          const { error: delErr } = await matchJhQuery(
            supabaseClient.from('jobhistory').update(applyStampIfAllowed({ is_deleted: true }, stampValue)),
            rec
          );
          if (delErr) {
            msgEl.style.color = '#FCA5A5';
            msgEl.textContent = delErr.message || 'Failed to delete job history.';
            return;
          }
          msgEl.style.color = '#6EE7B7';
          msgEl.textContent = `Deleted job history entry (${rec.effdate}).`;
          showToast('Job history entry deleted.', 'success');
          await loadJobHistory();
          await renderEmployeeRows();
        });
      });
    }

    await loadJobHistory();
  }

  function openDepartmentFormModal(existingDept = null) {
    const isEdit = Boolean(existingDept);
    if (isEdit && !hasEmployeeRight('edit')) return;
    if (!isEdit && !hasEmployeeRight('add')) return;

    document.getElementById('dept-form-overlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'dept-form-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const codeVal = existingDept?.deptcode ?? existingDept?.deptno ?? '';
    const nameVal = existingDept?.deptname ?? existingDept?.department_name ?? '';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:460px;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';
    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <h3 style="margin:0;font-size:1.05rem;">${isEdit ? 'Edit Department' : 'Add Department'}</h3>
        <button type="button" id="dept-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      <form id="dept-form" style="display:grid;gap:0.8rem;">
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Department Code *</label>
          <input type="text" id="dept-code" required maxlength="30" value="${escapeHtml(codeVal)}" ${isEdit ? 'readonly' : ''} placeholder="e.g. HR, FIN, OPS" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
        </div>
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Department Name *</label>
          <input type="text" id="dept-name" required maxlength="150" value="${escapeHtml(nameVal)}" placeholder="e.g. Human Resources" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
        </div>
        <div id="dept-msg" style="font-size:0.8rem;min-height:18px;color:#FCA5A5;"></div>
        <div style="display:flex;justify-content:flex-end;gap:0.6rem;">
          <button type="button" id="dept-cancel" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #374151;background:transparent;color:#E5E7EB;cursor:pointer;">Cancel</button>
          <button type="submit" style="padding:0.45rem 1rem;border-radius:6px;border:1px solid #059669;background:#047857;color:#ECFDF5;font-weight:500;cursor:pointer;">Save</button>
        </div>
      </form>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    modal.querySelector('#dept-close').addEventListener('click', close);
    modal.querySelector('#dept-cancel').addEventListener('click', close);

    modal.querySelector('#dept-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const deptcode = modal.querySelector('#dept-code').value.trim();
      const deptname = modal.querySelector('#dept-name').value.trim();
      const msgEl = modal.querySelector('#dept-msg');
      if (!deptcode || !deptname) return;

      const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
      const res = isEdit
        ? await supabaseClient
            .from('department')
            .update(applyStampIfAllowed({ deptname }, stampValue))
            .eq('deptcode', codeVal)
        : await supabaseClient
            .from('department')
            .insert(applyStampIfAllowed({ deptcode, deptname, is_deleted: false }, stampValue));

      if (res.error) {
        msgEl.textContent = res.error.message || 'Failed to save department.';
        return;
      }
      employeeState.lastNotice = isEdit ? `Updated department ${deptcode}.` : `Created department ${deptcode}.`;
      showToast(employeeState.lastNotice, 'success');
      close();
      await renderEmployeeModule();
    });
  }

  function openJobFormModal(existingJob = null) {
    const isEdit = Boolean(existingJob);
    if (isEdit && !hasEmployeeRight('edit')) return;
    if (!isEdit && !hasEmployeeRight('add')) return;

    document.getElementById('job-form-overlay')?.remove();
    const overlay = document.createElement('div');
    overlay.id = 'job-form-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const codeVal = existingJob?.jobcode ?? existingJob?.jobno ?? '';
    const titleVal = existingJob?.jobtitle ?? existingJob?.job_title ?? '';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:460px;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';
    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <h3 style="margin:0;font-size:1.05rem;">${isEdit ? 'Edit Job' : 'Add Job'}</h3>
        <button type="button" id="job-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      <form id="job-form" style="display:grid;gap:0.8rem;">
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Job Code *</label>
          <input type="text" id="job-code" required maxlength="30" value="${escapeHtml(codeVal)}" ${isEdit ? 'readonly' : ''} placeholder="e.g. MGR, DEV, SLS" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
        </div>
        <div>
          <label style="display:block;font-size:0.78rem;color:#9CA3AF;margin-bottom:0.25rem;">Job Title *</label>
          <input type="text" id="job-title" required maxlength="150" value="${escapeHtml(titleVal)}" placeholder="e.g. Sales Specialist" style="width:100%;box-sizing:border-box;padding:0.48rem 0.65rem;border-radius:6px;border:1px solid #2D323E;background:#0E1015;color:#F9FAFB;" />
        </div>
        <div id="job-msg" style="font-size:0.8rem;min-height:18px;color:#FCA5A5;"></div>
        <div style="display:flex;justify-content:flex-end;gap:0.6rem;">
          <button type="button" id="job-cancel" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #374151;background:transparent;color:#E5E7EB;cursor:pointer;">Cancel</button>
          <button type="submit" style="padding:0.45rem 1rem;border-radius:6px;border:1px solid #059669;background:#047857;color:#ECFDF5;font-weight:500;cursor:pointer;">Save</button>
        </div>
      </form>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    const close = () => overlay.remove();
    modal.querySelector('#job-close').addEventListener('click', close);
    modal.querySelector('#job-cancel').addEventListener('click', close);

    modal.querySelector('#job-form').addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const jobcode = modal.querySelector('#job-code').value.trim();
      const jobtitle = modal.querySelector('#job-title').value.trim();
      const msgEl = modal.querySelector('#job-msg');
      if (!jobcode || !jobtitle) return;

      const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
      const res = isEdit
        ? await supabaseClient
            .from('job')
            .update(applyStampIfAllowed({ jobtitle }, stampValue))
            .eq('jobcode', codeVal)
        : await supabaseClient
            .from('job')
            .insert(applyStampIfAllowed({ jobcode, jobtitle, is_deleted: false }, stampValue));

      if (res.error) {
        msgEl.textContent = res.error.message || 'Failed to save job.';
        return;
      }
      employeeState.lastNotice = isEdit ? `Updated job ${jobcode}.` : `Created job ${jobcode}.`;
      showToast(employeeState.lastNotice, 'success');
      close();
      await renderEmployeeModule();
    });
  }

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
          .update(
            applyStampIfAllowed(
              { lastname, firstname, gender, birthdate, hiredate, sepdate },
              stampValue
            )
          )
          .eq('empno', existingEmp.empno);
        opError = error;
      } else {
        const { error } = await supabaseClient.from('employee').insert(
          applyStampIfAllowed(
            { empno, lastname, firstname, gender, birthdate, hiredate, sepdate, is_deleted: false },
            stampValue
          )
        );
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
      await renderEmployeeRows();
    });
  }

  async function renderEmployeeRows() {
    const token = nextRenderToken();
    const wrapEl = document.getElementById('emp-table-wrap');
    const statusEl = document.getElementById('emp-action-status');
    if (!wrapEl) return;

    const canEdit = hasEmployeeRight('edit');
    const canDelete = hasEmployeeRight('delete');
    const canRestore = hasEmployeeRight('restore');
    const canViewJh = hasJobHistoryRight();
    const showStamp = canViewStampForRole(currentRole);

    if (statusEl) {
      statusEl.style.color = '#6EE7B7';
      statusEl.textContent = employeeState.lastNotice;
    }

    let query = supabaseClient.from('employee').select('*').order('empno', { ascending: true }).limit(150);
    if (employeeState.lifecycle === 'active') {
      query = query.eq('is_deleted', false);
    } else if (employeeState.lifecycle === 'deleted') {
      query = query.eq('is_deleted', true);
    }
    if (employeeState.gender !== 'ALL') {
      query = query.eq('gender', employeeState.gender);
    }

    const [{ data, error }, { data: deptRows }, { data: jobRows }, { data: jhRows }] = await Promise.all([
      query,
      safeSelectTable(supabaseClient, 'department', (q) => q.eq('is_deleted', false)),
      safeSelectTable(supabaseClient, 'job', (q) => q.eq('is_deleted', false)),
      canViewJh
        ? safeSelectTable(supabaseClient, 'jobhistory', (q) =>
            q.eq('is_deleted', false).order('effdate', { ascending: false })
          )
        : Promise.resolve({ data: [] }),
    ]);

    if (token !== renderToken) return;

    if (error) {
      wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading employees: ${escapeHtml(error.message)}</p>`;
      return;
    }

    const latestJhByEmp = new Map();
    for (const jh of jhRows || []) {
      const key = String(jh.empno || '');
      if (!latestJhByEmp.has(key)) latestJhByEmp.set(key, jh);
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

    const showActionsCol = canEdit || canDelete || canRestore || canViewJh;
    const headers = [
      'EMPNO',
      'LASTNAME',
      'FIRSTNAME',
      'GENDER',
      'BIRTHDATE',
      'HIREDATE',
      'SEPDATE',
      ...(canViewJh ? ['CURRENT JOB / SALARY'] : []),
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
        const latestJh = latestJhByEmp.get(String(row.empno || ''));
        const jhSummary = latestJh
          ? `${latestJh.jobcode || latestJh.deptcode || 'Assigned'} · ${latestJh.salary !== null && latestJh.salary !== undefined ? formatPhp(latestJh.salary) : '—'}`
          : '—';

        const statusBadge = isDeleted
          ? '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#451A1A;color:#FCA5A5;">DELETED</span>'
          : '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#064E3B;color:#6EE7B7;">ACTIVE</span>';

        const actionButtons = [];
        if (canViewJh) {
          actionButtons.push(
            `<button type="button" class="emp-jh-btn" data-empno="${escapeHtml(row.empno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #3B82F6;background:#172554;color:#BFDBFE;cursor:pointer;">Job History</button>`
          );
        }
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
            ${
              canViewJh
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.8rem;color:#A7F3D0;">${escapeHtml(jhSummary)}</td>`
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
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;white-space:nowrap;"><div style="display:inline-flex;align-items:center;gap:0.35rem;flex-wrap:nowrap;">${actionButtons.join('') || '<span style="color:#6B7280;font-size:0.75rem;">—</span>'}</div></td>`
                : ''
            }
          </tr>
        `;
      })
      .join('');

    wrapEl.innerHTML = `
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;">
          <thead><tr>${ths}</tr></thead>
          <tbody>${trs || `<tr><td colspan="${headers.length}" style="padding:0.75rem;color:#9CA3AF;">No matching employee records found.</td></tr>`}</tbody>
        </table>
      </div>
    `;

    const rowByEmpno = new Map((data || []).map((r) => [String(r.empno), r]));

    wrapEl.querySelectorAll('.emp-jh-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const rec = rowByEmpno.get(btn.dataset.empno);
        if (rec) openEmployeeJobHistoryModal(rec, deptRows || [], jobRows || []);
      });
    });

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
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: delErr } = await supabaseClient
          .from('employee')
          .update(applyStampIfAllowed({ is_deleted: true }, stampValue))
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
        await renderEmployeeRows();
      });
    });

    wrapEl.querySelectorAll('.emp-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const empno = btn.dataset.empno;
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: resErr } = await supabaseClient
          .from('employee')
          .update(applyStampIfAllowed({ is_deleted: false }, stampValue))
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
        await renderEmployeeRows();
      });
    });
  }

  async function renderEmployeeModule() {
    const token = nextRenderToken();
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

    panelDescription.textContent = MODULE_CONFIG.employees.desc;

    const tabBtnStyle = (active) =>
      `padding:0.35rem 0.75rem;border-radius:6px;border:1px solid ${active ? '#3B82F6' : '#2A2D37'};background:${active ? '#172554' : '#0F1117'};color:${active ? '#BFDBFE' : '#9CA3AF'};font-size:0.78rem;font-weight:500;cursor:pointer;`;

    tableContainer.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:0.45rem;margin-bottom:0.8rem;">
        <button type="button" id="hr-tab-emp" style="${tabBtnStyle(employeeState.tab === 'employees')}">Employees</button>
        <button type="button" id="hr-tab-dept" style="${tabBtnStyle(employeeState.tab === 'departments')}">Departments</button>
        <button type="button" id="hr-tab-job" style="${tabBtnStyle(employeeState.tab === 'jobs')}">Jobs</button>
      </div>
      <div id="hr-sub-wrap"><p class="ledger-empty-copy">Loading HR records...</p></div>
    `;

    document.getElementById('hr-tab-emp')?.addEventListener('click', () => {
      employeeState.tab = 'employees';
      renderEmployeeModule();
    });
    document.getElementById('hr-tab-dept')?.addEventListener('click', () => {
      employeeState.tab = 'departments';
      renderEmployeeModule();
    });
    document.getElementById('hr-tab-job')?.addEventListener('click', () => {
      employeeState.tab = 'jobs';
      renderEmployeeModule();
    });

    const subWrap = document.getElementById('hr-sub-wrap');

    if (employeeState.tab === 'departments') {
      const { data: deptRows, error: deptErr } = await safeSelectTable(supabaseClient, 'department', (q) =>
        q.eq('is_deleted', false).order('deptcode', { ascending: true }).limit(100)
      );
      if (token !== renderToken) return;
      if (deptErr) {
        subWrap.innerHTML = `<p class="ledger-empty-copy">Departments table unavailable: ${escapeHtml(deptErr.message)}</p>`;
        return;
      }
      const activeDepts = deptRows || [];
      const trs = activeDepts
        .map((d) => {
          const code = d.deptcode ?? d.deptno ?? '';
          const name = d.deptname ?? d.department_name ?? '';
          return `
            <tr>
              <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(code)}</td>
              <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(name)}</td>
              ${
                canEdit || canDelete
                  ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;white-space:nowrap;"><div style="display:inline-flex;align-items:center;gap:0.35rem;flex-wrap:nowrap;">
                      ${canEdit ? `<button type="button" class="dept-edit-btn" data-code="${escapeHtml(code)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Edit</button>` : ''}
                      ${canDelete ? `<button type="button" class="dept-del-btn" data-code="${escapeHtml(code)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Delete</button>` : ''}
                    </div></td>`
                  : ''
              }
            </tr>
          `;
        })
        .join('');

      subWrap.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
          <span style="font-size:0.78rem;color:#6EE7B7;">${escapeHtml(employeeState.lastNotice)}</span>
          ${canAdd ? '<button type="button" id="dept-add-btn" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.8rem;font-weight:500;cursor:pointer;">+ New Department</button>' : ''}
        </div>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">DEPT CODE</th>
                <th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">DEPARTMENT NAME</th>
                ${canEdit || canDelete ? '<th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">ACTIONS</th>' : ''}
              </tr>
            </thead>
            <tbody>${trs || '<tr><td colspan="3" style="padding:0.75rem;color:#9CA3AF;">No departments found.</td></tr>'}</tbody>
          </table>
        </div>
      `;

      const deptMap = new Map(activeDepts.map((d) => [String(d.deptcode ?? d.deptno ?? ''), d]));
      document.getElementById('dept-add-btn')?.addEventListener('click', () => openDepartmentFormModal(null));
      subWrap.querySelectorAll('.dept-edit-btn').forEach((btn) =>
        btn.addEventListener('click', () => {
          const rec = deptMap.get(btn.dataset.code);
          if (rec) openDepartmentFormModal(rec);
        })
      );
      subWrap.querySelectorAll('.dept-del-btn').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const code = btn.dataset.code;
          if (!window.confirm(`Delete department ${code}?`)) return;
          const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
          const { error: dErr } = await supabaseClient
            .from('department')
            .update(applyStampIfAllowed({ is_deleted: true }, stampValue))
            .eq('deptcode', code);
          if (dErr) return showToast(dErr.message || 'Delete failed.', 'error');
          employeeState.lastNotice = `Deleted department ${code}.`;
          showToast(employeeState.lastNotice, 'success');
          await renderEmployeeModule();
        })
      );
      return;
    }

    if (employeeState.tab === 'jobs') {
      const { data: jobRows, error: jobErr } = await safeSelectTable(supabaseClient, 'job', (q) =>
        q.eq('is_deleted', false).order('jobcode', { ascending: true }).limit(100)
      );
      if (token !== renderToken) return;
      if (jobErr) {
        subWrap.innerHTML = `<p class="ledger-empty-copy">Jobs table unavailable: ${escapeHtml(jobErr.message)}</p>`;
        return;
      }
      const activeJobs = jobRows || [];
      const trs = activeJobs
        .map((j) => {
          const code = j.jobcode ?? j.jobno ?? '';
          const title = j.jobtitle ?? j.job_title ?? '';
          return `
            <tr>
              <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(code)}</td>
              <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(title)}</td>
              ${
                canEdit || canDelete
                  ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;white-space:nowrap;"><div style="display:inline-flex;align-items:center;gap:0.35rem;flex-wrap:nowrap;">
                      ${canEdit ? `<button type="button" class="job-edit-btn" data-code="${escapeHtml(code)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Edit</button>` : ''}
                      ${canDelete ? `<button type="button" class="job-del-btn" data-code="${escapeHtml(code)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Delete</button>` : ''}
                    </div></td>`
                  : ''
              }
            </tr>
          `;
        })
        .join('');

      subWrap.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.75rem;">
          <span style="font-size:0.78rem;color:#6EE7B7;">${escapeHtml(employeeState.lastNotice)}</span>
          ${canAdd ? '<button type="button" id="job-add-btn" style="padding:0.45rem 0.85rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.8rem;font-weight:500;cursor:pointer;">+ New Job</button>' : ''}
        </div>
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">JOB CODE</th>
                <th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">JOB TITLE</th>
                ${canEdit || canDelete ? '<th style="text-align:left;padding:0.55rem 0.75rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.75rem;text-transform:uppercase;">ACTIONS</th>' : ''}
              </tr>
            </thead>
            <tbody>${trs || '<tr><td colspan="3" style="padding:0.75rem;color:#9CA3AF;">No jobs found.</td></tr>'}</tbody>
          </table>
        </div>
      `;

      const jobMap = new Map(activeJobs.map((j) => [String(j.jobcode ?? j.jobno ?? ''), j]));
      document.getElementById('job-add-btn')?.addEventListener('click', () => openJobFormModal(null));
      subWrap.querySelectorAll('.job-edit-btn').forEach((btn) =>
        btn.addEventListener('click', () => {
          const rec = jobMap.get(btn.dataset.code);
          if (rec) openJobFormModal(rec);
        })
      );
      subWrap.querySelectorAll('.job-del-btn').forEach((btn) =>
        btn.addEventListener('click', async () => {
          const code = btn.dataset.code;
          if (!window.confirm(`Delete job ${code}?`)) return;
          const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
          const { error: jErr } = await supabaseClient
            .from('job')
            .update(applyStampIfAllowed({ is_deleted: true }, stampValue))
            .eq('jobcode', code);
          if (jErr) return showToast(jErr.message || 'Delete failed.', 'error');
          employeeState.lastNotice = `Deleted job ${code}.`;
          showToast(employeeState.lastNotice, 'success');
          await renderEmployeeModule();
        })
      );
      return;
    }

    subWrap.innerHTML = `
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

    const debouncedSearch = debounce(() => renderEmployeeRows(), 220);
    document.getElementById('emp-search-input')?.addEventListener('input', (e) => {
      employeeState.search = e.target.value;
      debouncedSearch();
    });
    document.getElementById('emp-gender-filter')?.addEventListener('change', (e) => {
      employeeState.gender = e.target.value;
      renderEmployeeRows();
    });
    document.getElementById('emp-status-filter')?.addEventListener('change', (e) => {
      employeeState.lifecycle = e.target.value;
      renderEmployeeRows();
    });
    document.getElementById('emp-add-btn')?.addEventListener('click', () => openEmployeeFormModal(null));

    await renderEmployeeRows();
  }

  // ---------------- SALES, LINE ITEMS, PAYMENTS & BALANCES MODULE ----------------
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
          <div id="sale-total-preview" style="margin-top:0.7rem;text-align:right;font-size:0.88rem;font-weight:600;color:#A7F3D0;">Estimated Total: ${escapeHtml(formatPhp(0))}</div>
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

      const { error: saleErr } = await supabaseClient.from('sales').insert(
        applyStampIfAllowed({ transno, salesdate, custno, empno, is_deleted: false }, stampValue)
      );

      if (saleErr) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = saleErr.message || 'Failed to create sales header.';
        submitBtn.disabled = false;
        return;
      }

      const detailPayloads = lineItems.map((item) =>
        applyStampIfAllowed(
          { transno, prodcode: item.prodcode, quantity: item.quantity, is_deleted: false },
          stampValue
        )
      );

      const { error: detErr } = await supabaseClient.from('salesdetail').insert(detailPayloads);
      if (detErr) {
        await supabaseClient.from('sales').delete().eq('transno', transno);
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = detErr.message || 'Failed to save line items; rolled back sale header.';
        submitBtn.disabled = false;
        return;
      }

      salesState.lastNotice = `Created sale ${transno} (${lineItems.length} line item(s)).`;
      showToast(salesState.lastNotice, 'success');
      closeModal();
      await refreshAllKpis();
      await renderSalesRows();
    });
  }

  async function openSaleDetailsModal(saleRow, priceByProdcode, productsList) {
    document.getElementById('saledetail-modal-overlay')?.remove();

    const canEditItems = hasSalesRight('add') || hasSalesRight('edit') || hasSalesRight('delete');
    const prodOptions = (productsList || [])
      .map((p) => `<option value="${escapeHtml(p.prodcode)}">${escapeHtml(p.prodcode)} — ${escapeHtml(p.description || '')}</option>`)
      .join('');

    const overlay = document.createElement('div');
    overlay.id = 'saledetail-modal-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:720px;max-height:86vh;overflow:auto;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.9rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">Sales Details — ${escapeHtml(saleRow.transno)}</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">Date: ${escapeHtml(saleRow.salesdate || '—')} · Customer: ${escapeHtml(saleRow.custno || '—')} · Employee: ${escapeHtml(saleRow.empno || '—')}</p>
        </div>
        <button type="button" id="sd-modal-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      ${
        canEditItems && !saleRow.is_deleted
          ? `
        <form id="sd-add-form" style="display:grid;grid-template-columns:2fr 1fr auto;gap:0.5rem;align-items:end;background:#0F1117;border:1px solid #23252C;border-radius:8px;padding:0.65rem;margin-bottom:0.85rem;">
          <div>
            <label style="display:block;font-size:0.72rem;color:#9CA3AF;margin-bottom:0.2rem;">Product</label>
            <select id="sd-prod" style="width:100%;box-sizing:border-box;padding:0.38rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.78rem;">
              <option value="">Select Product...</option>
              ${prodOptions}
            </select>
          </div>
          <div>
            <label style="display:block;font-size:0.72rem;color:#9CA3AF;margin-bottom:0.2rem;">Quantity</label>
            <input type="number" id="sd-qty" min="0.01" step="0.01" value="1" style="width:100%;box-sizing:border-box;padding:0.38rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.78rem;" />
          </div>
          <button type="submit" style="padding:0.42rem 0.75rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.78rem;font-weight:500;cursor:pointer;">+ Add Item</button>
        </form>
      `
          : ''
      }
      <div id="sd-msg" style="font-size:0.8rem;min-height:18px;margin-bottom:0.4rem;color:#6EE7B7;"></div>
      <div id="sd-list-wrap"><p class="ledger-empty-copy">Loading line items...</p></div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    modal.querySelector('#sd-modal-close').addEventListener('click', () => overlay.remove());

    const msgEl = modal.querySelector('#sd-msg');
    const listWrap = modal.querySelector('#sd-list-wrap');

    async function loadItems() {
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
      const itemMap = new Map();

      const trs = items
        .map((item, idx) => {
          const qty = Number(item.quantity || 0);
          const unitPrice = getPriceForProductOnDate(
            priceByProdcode.get(String(item.prodcode || '')) || [],
            saleRow.salesdate
          );
          const lineTotal = unitPrice !== null ? qty * unitPrice : null;
          if (lineTotal !== null) grandTotal += lineTotal;
          const key = item.salesdetail_id ?? item.id ?? `${item.transno}__${item.prodcode}__${idx}`;
          itemMap.set(String(key), item);

          return `
            <tr>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(item.prodcode)}</td>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(qty)}</td>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#9CA3AF;">${escapeHtml(unitPrice !== null ? formatPhp(unitPrice) : '—')}</td>
              <td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#A7F3D0;font-weight:500;">${escapeHtml(lineTotal !== null ? formatPhp(lineTotal) : '—')}</td>
              ${
                canEditItems && !saleRow.is_deleted
                  ? `<td style="padding:0.5rem 0.7rem;border-bottom:1px solid #181A20;white-space:nowrap;"><div style="display:inline-flex;align-items:center;gap:0.3rem;flex-wrap:nowrap;">
                      <button type="button" class="sd-edit-btn" data-key="${escapeHtml(key)}" style="padding:0.2rem 0.45rem;font-size:0.72rem;border-radius:4px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Edit Qty</button>
                      <button type="button" class="sd-del-btn" data-key="${escapeHtml(key)}" style="padding:0.2rem 0.45rem;font-size:0.72rem;border-radius:4px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Remove</button>
                    </div></td>`
                  : ''
              }
            </tr>
          `;
        })
        .join('');

      listWrap.innerHTML = `
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">PRODCODE</th>
                <th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">QUANTITY</th>
                <th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">UNIT PRICE</th>
                <th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">LINE AMOUNT</th>
                ${canEditItems && !saleRow.is_deleted ? '<th style="text-align:left;padding:0.5rem 0.7rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.74rem;text-transform:uppercase;">ACTIONS</th>' : ''}
              </tr>
            </thead>
            <tbody>${trs}</tbody>
          </table>
        </div>
        <div style="margin-top:0.8rem;text-align:right;font-size:0.9rem;font-weight:600;color:#A7F3D0;">
          Transaction Total: ${escapeHtml(formatPhp(grandTotal))}
        </div>
      `;

      function matchSdQuery(q, rec) {
        if (rec.salesdetail_id !== undefined && rec.salesdetail_id !== null) return q.eq('salesdetail_id', rec.salesdetail_id);
        if (rec.id !== undefined && rec.id !== null) return q.eq('id', rec.id);
        return q.eq('transno', rec.transno).eq('prodcode', rec.prodcode);
      }

      listWrap.querySelectorAll('.sd-edit-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const rec = itemMap.get(btn.dataset.key);
          if (!rec) return;
          const nextQtyStr = window.prompt(`Update quantity for ${rec.prodcode}:`, String(rec.quantity ?? '1'));
          if (nextQtyStr === null) return;
          const nextQty = Number(nextQtyStr);
          if (Number.isNaN(nextQty) || nextQty <= 0) {
            msgEl.style.color = '#FCA5A5';
            msgEl.textContent = 'Quantity must be greater than 0.';
            return;
          }
          const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
          const { error: updErr } = await matchSdQuery(
            supabaseClient.from('salesdetail').update(applyStampIfAllowed({ quantity: nextQty }, stampValue)),
            rec
          );
          if (updErr) {
            msgEl.style.color = '#FCA5A5';
            msgEl.textContent = updErr.message || 'Failed to update line item.';
            return;
          }
          msgEl.style.color = '#6EE7B7';
          msgEl.textContent = `Updated ${rec.prodcode} quantity to ${nextQty}.`;
          showToast('Line item updated.', 'success');
          await loadItems();
          await renderSalesRows();
        });
      });

      listWrap.querySelectorAll('.sd-del-btn').forEach((btn) => {
        btn.addEventListener('click', async () => {
          const rec = itemMap.get(btn.dataset.key);
          if (!rec) return;
          if (!window.confirm(`Remove line item ${rec.prodcode}?`)) return;
          const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
          const { error: delErr } = await matchSdQuery(
            supabaseClient.from('salesdetail').update(applyStampIfAllowed({ is_deleted: true }, stampValue)),
            rec
          );
          if (delErr) {
            msgEl.style.color = '#FCA5A5';
            msgEl.textContent = delErr.message || 'Failed to remove line item.';
            return;
          }
          msgEl.style.color = '#6EE7B7';
          msgEl.textContent = `Removed line item ${rec.prodcode}.`;
          showToast('Line item removed.', 'success');
          await loadItems();
          await renderSalesRows();
        });
      });
    }

    await loadItems();

    modal.querySelector('#sd-add-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const prodcode = modal.querySelector('#sd-prod').value.trim();
      const quantity = Number(modal.querySelector('#sd-qty').value);
      if (!prodcode || Number.isNaN(quantity) || quantity <= 0) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = 'Select a product and quantity > 0.';
        return;
      }
      const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
      const { error: insErr } = await supabaseClient.from('salesdetail').insert(
        applyStampIfAllowed(
          { transno: saleRow.transno, prodcode, quantity, is_deleted: false },
          stampValue
        )
      );
      if (insErr) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = insErr.message || 'Failed to add line item.';
        return;
      }
      msgEl.style.color = '#6EE7B7';
      msgEl.textContent = `Added ${prodcode} (x${quantity}).`;
      showToast('Line item added.', 'success');
      await loadItems();
      await renderSalesRows();
    });
  }

  async function openPaymentBalanceModal(saleRow, saleTotal, paidTotal) {
    const canViewPayments = hasPaymentRight('view');
    const canAddPayment = hasPaymentRight('add') && !saleRow.is_deleted;

    if (!canViewPayments && !canAddPayment) {
      showToast('Access denied: Missing payments permission.', 'error');
      return;
    }

    document.getElementById('payment-modal-overlay')?.remove();
    const balance = Math.max(0, Number(saleTotal || 0) - Number(paidTotal || 0));

    const overlay = document.createElement('div');
    overlay.id = 'payment-modal-overlay';
    overlay.style.cssText =
      'position:fixed;inset:0;background:rgba(0,0,0,0.72);display:flex;align-items:center;justify-content:center;z-index:9999;padding:1rem;';

    const modal = document.createElement('div');
    modal.style.cssText =
      'width:100%;max-width:560px;max-height:86vh;overflow:auto;background:#14161C;border:1px solid #2A2D37;border-radius:12px;padding:1.25rem;color:#F3F4F6;';

    modal.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.85rem;">
        <div>
          <h3 style="margin:0;font-size:1.05rem;">Payments & Balance — ${escapeHtml(saleRow.transno)}</h3>
          <p style="margin:0.2rem 0 0;font-size:0.78rem;color:#9CA3AF;">Customer: ${escapeHtml(saleRow.custno || '—')} · Total: ${escapeHtml(formatPhp(saleTotal))}${
            canViewPayments
              ? ` · Paid: ${escapeHtml(formatPhp(paidTotal))} · Balance: <strong style="color:#FBBF24;">${escapeHtml(formatPhp(balance))}</strong>`
              : ''
          }</p>
        </div>
        <button type="button" id="pay-close" style="background:none;border:1px solid #374151;color:#E5E7EB;border-radius:6px;padding:0.25rem 0.6rem;cursor:pointer;">✕</button>
      </div>
      ${
        canAddPayment
          ? `
        <form id="pay-add-form" style="display:grid;grid-template-columns:1fr 1fr 1fr auto;gap:0.5rem;align-items:end;background:#0F1117;border:1px solid #23252C;border-radius:8px;padding:0.7rem;margin-bottom:0.85rem;">
          <div>
            <label style="display:block;font-size:0.72rem;color:#9CA3AF;margin-bottom:0.2rem;">Payment Date</label>
            <input type="date" id="pay-date" required value="${todayIsoDate()}" style="width:100%;box-sizing:border-box;padding:0.38rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.78rem;" />
          </div>
          <div>
            <label style="display:block;font-size:0.72rem;color:#9CA3AF;margin-bottom:0.2rem;">Amount (PHP)</label>
            <input type="number" step="0.01" min="0.01" id="pay-amount" required value="${balance > 0 ? balance.toFixed(2) : ''}" style="width:100%;box-sizing:border-box;padding:0.38rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.78rem;" />
          </div>
          <div>
            <label style="display:block;font-size:0.72rem;color:#9CA3AF;margin-bottom:0.2rem;">Method / Ref</label>
            <input type="text" id="pay-method" placeholder="Cash / Bank" style="width:100%;box-sizing:border-box;padding:0.38rem 0.5rem;border-radius:6px;border:1px solid #2D323E;background:#14161C;color:#F9FAFB;font-size:0.78rem;" />
          </div>
          <button type="submit" style="padding:0.42rem 0.7rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.78rem;font-weight:500;cursor:pointer;">+ Pay</button>
        </form>
      `
          : ''
      }
      <div id="pay-msg" style="font-size:0.8rem;min-height:18px;margin-bottom:0.4rem;color:#6EE7B7;"></div>
      <div id="pay-list">${
        canViewPayments
          ? '<p class="ledger-empty-copy">Loading payment history...</p>'
          : '<p class="ledger-empty-copy">Payment history is hidden (missing payments.view permission).</p>'
      }</div>
    `;

    overlay.appendChild(modal);
    document.body.appendChild(overlay);
    modal.querySelector('#pay-close').addEventListener('click', () => overlay.remove());

    const msgEl = modal.querySelector('#pay-msg');
    const listEl = modal.querySelector('#pay-list');

    async function loadPayments() {
      if (!canViewPayments) return;
      const { data, error } = await safeSelectTable(supabaseClient, 'payment', (q) =>
        q.eq('transno', saleRow.transno).eq('is_deleted', false)
      );
      if (error) {
        listEl.innerHTML = `<p class="ledger-empty-copy">Payment table not configured yet (${escapeHtml(error.message)}).</p>`;
        return;
      }
      const rows = data || [];
      if (!rows.length) {
        listEl.innerHTML = '<p class="ledger-empty-copy">No payments recorded yet for this transaction.</p>';
        return;
      }
      const trs = rows
        .map((p) => {
          const dt = p.paydate ?? p.payment_date ?? p.created_at ?? '';
          const amt = p.amount ?? p.payamt ?? 0;
          const ref = p.method ?? p.paymethod ?? p.remarks ?? '';
          return `
            <tr>
              <td style="padding:0.45rem 0.65rem;border-bottom:1px solid #181A20;font-size:0.8rem;color:#E5E7EB;">${escapeHtml(dt)}</td>
              <td style="padding:0.45rem 0.65rem;border-bottom:1px solid #181A20;font-size:0.8rem;color:#A7F3D0;font-weight:500;">${escapeHtml(formatPhp(amt))}</td>
              <td style="padding:0.45rem 0.65rem;border-bottom:1px solid #181A20;font-size:0.8rem;color:#9CA3AF;">${escapeHtml(ref || '—')}</td>
            </tr>
          `;
        })
        .join('');
      listEl.innerHTML = `
        <div style="overflow-x:auto;">
          <table style="width:100%;border-collapse:collapse;">
            <thead>
              <tr>
                <th style="text-align:left;padding:0.45rem 0.65rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.73rem;text-transform:uppercase;">DATE</th>
                <th style="text-align:left;padding:0.45rem 0.65rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.73rem;text-transform:uppercase;">AMOUNT</th>
                <th style="text-align:left;padding:0.45rem 0.65rem;border-bottom:1px solid #23252C;color:#9CA3AF;font-size:0.73rem;text-transform:uppercase;">METHOD / REF</th>
              </tr>
            </thead>
            <tbody>${trs}</tbody>
          </table>
        </div>
      `;
    }

    await loadPayments();

    modal.querySelector('#pay-add-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (!canAddPayment) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = 'Access denied: Missing payments.add permission.';
        return;
      }
      const paydate = modal.querySelector('#pay-date').value;
      const amount = Number(modal.querySelector('#pay-amount').value);
      const method = modal.querySelector('#pay-method').value.trim() || null;
      if (!paydate || Number.isNaN(amount) || amount <= 0) return;

      const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
      const { error: pErr } = await supabaseClient.from('payment').insert(
        applyStampIfAllowed({ transno: saleRow.transno, paydate, amount, method, is_deleted: false }, stampValue)
      );
      if (pErr) {
        msgEl.style.color = '#FCA5A5';
        msgEl.textContent = pErr.message || 'Failed to record payment.';
        return;
      }
      msgEl.style.color = '#6EE7B7';
      msgEl.textContent = `Recorded payment of ${formatPhp(amount)} for ${saleRow.transno}.`;
      showToast('Payment recorded.', 'success');
      await loadPayments();
      await renderSalesRows();
    });
  }

  async function renderSalesRows() {
    const token = nextRenderToken();
    const wrapEl = document.getElementById('sale-table-wrap');
    const statusEl = document.getElementById('sale-action-status');
    if (!wrapEl) return;

    const canDelete = hasSalesRight('delete');
    const canRestore = hasSalesRight('restore');
    const canViewPrice = hasPriceRight('view');
    const canViewPayments = hasPaymentRight('view');
    const canAddPayments = hasPaymentRight('add');
    const canAccessPayments = canViewPayments || canAddPayments;
    const showStamp = canViewStampForRole(currentRole);

    if (statusEl) {
      statusEl.style.color = '#6EE7B7';
      statusEl.textContent = salesState.lastNotice;
    }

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
      { data: detailData, error: detailErr },
      { data: priceData, error: priceErr },
      { data: payData },
    ] = await Promise.all([
      saleQuery,
      supabaseClient.from('salesdetail').select('*').eq('is_deleted', false).limit(1000),
      canViewPrice
        ? supabaseClient.from('pricehist').select('*').eq('is_deleted', false).order('effdate', { ascending: false }).limit(1000)
        : Promise.resolve({ data: [], error: null }),
      canViewPayments
        ? safeSelectTable(supabaseClient, 'payment', (q) => q.eq('is_deleted', false))
        : Promise.resolve({ data: [] }),
    ]);

    if (token !== renderToken) return;

    if (saleErr) {
      wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading sales: ${escapeHtml(saleErr.message)}</p>`;
      return;
    }

    if (detailErr || priceErr) {
      const msg = detailErr?.message || priceErr?.message;
      showToast(`Sales ledger query warning: ${msg}`, 'error');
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

    const paidByTransno = new Map();
    for (const p of payData || []) {
      const tno = String(p.transno || '');
      const amt = Number(p.amount ?? p.payamt ?? 0);
      if (!Number.isNaN(amt)) {
        paidByTransno.set(tno, (paidByTransno.get(tno) || 0) + amt);
      }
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

    const totalsAndPaidByTransno = new Map();

    const headers = [
      'TRANSNO',
      'SALESDATE',
      'CUSTNO',
      'EMPNO',
      'ITEMS',
      ...(canViewPrice ? ['TOTAL (PHP)'] : []),
      ...(canAccessPayments ? ['BALANCE'] : []),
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
        const tno = String(row.transno || '');
        const items = detailsByTransno.get(tno) || [];
        let saleTotal = 0;
        for (const it of items) {
          const unitPrice = canViewPrice
            ? getPriceForProductOnDate(priceByProdcode.get(String(it.prodcode || '')) || [], row.salesdate)
            : null;
          if (unitPrice !== null) saleTotal += Number(it.quantity || 0) * unitPrice;
        }
        const paidTotal = paidByTransno.get(tno) || 0;
        const balance = Math.max(0, saleTotal - paidTotal);
        totalsAndPaidByTransno.set(tno, { saleTotal, paidTotal });

        const statusBadge = isDeleted
          ? '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#451A1A;color:#FCA5A5;">DELETED</span>'
          : '<span style="padding:0.15rem 0.45rem;border-radius:4px;font-size:0.72rem;background:#064E3B;color:#6EE7B7;">ACTIVE</span>';

        const actionButtons = [
          `<button type="button" class="sale-items-btn" data-transno="${escapeHtml(tno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #3B82F6;background:#172554;color:#BFDBFE;cursor:pointer;">Items</button>`,
        ];
        if (canAccessPayments) {
          actionButtons.push(
            `<button type="button" class="sale-pay-btn" data-transno="${escapeHtml(tno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #047857;background:#064E3B;color:#A7F3D0;cursor:pointer;">Pay / Bal</button>`
          );
        }
        if (canDelete && !isDeleted) {
          actionButtons.push(
            `<button type="button" class="sale-delete-btn" data-transno="${escapeHtml(tno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #7F1D1D;background:#2A1215;color:#FCA5A5;cursor:pointer;">Delete</button>`
          );
        }
        if (canRestore && isDeleted) {
          actionButtons.push(
            `<button type="button" class="sale-restore-btn" data-transno="${escapeHtml(tno)}" style="padding:0.25rem 0.5rem;font-size:0.74rem;border-radius:5px;border:1px solid #065F46;background:#064E3B;color:#A7F3D0;cursor:pointer;">Restore</button>`
          );
        }

        return `
          <tr>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(tno)}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.salesdate || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.custno || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.empno || '')}</td>
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(items.length)}</td>
            ${
              canViewPrice
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#A7F3D0;font-weight:500;">${escapeHtml(formatPhp(saleTotal))}</td>`
                : ''
            }
            ${
              canAccessPayments
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:${canViewPayments && balance > 0 ? '#FBBF24' : '#9CA3AF'};">${escapeHtml(canViewPayments ? formatPhp(balance) : '—')}</td>`
                : ''
            }
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${statusBadge}</td>
            ${
              showStamp
                ? `<td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;">${escapeHtml(row.stamp || '')}</td>`
                : ''
            }
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;white-space:nowrap;"><div style="display:inline-flex;align-items:center;gap:0.35rem;flex-wrap:nowrap;">${actionButtons.join('')}</div></td>
          </tr>
        `;
      })
      .join('');

    wrapEl.innerHTML = `
      <div style="overflow-x:auto;">
        <table style="width:100%;border-collapse:collapse;">
          <thead><tr>${ths}</tr></thead>
          <tbody>${trs || `<tr><td colspan="${headers.length}" style="padding:0.75rem;color:#9CA3AF;">No matching sales records found.</td></tr>`}</tbody>
        </table>
      </div>
    `;

    const rowByTransno = new Map((saleData || []).map((r) => [String(r.transno), r]));

    wrapEl.querySelectorAll('.sale-items-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const rec = rowByTransno.get(btn.dataset.transno);
        if (!rec) return;
        const [{ data: prodData }, { data: freshPriceData }] = await Promise.all([
          supabaseClient.from('product').select('prodcode, description, unit').eq('is_deleted', false).limit(300),
          canViewPrice
            ? supabaseClient.from('pricehist').select('*').eq('is_deleted', false).order('effdate', { ascending: false }).limit(1000)
            : Promise.resolve({ data: [] }),
        ]);
        const freshPriceMap = new Map();
        for (const ph of freshPriceData || []) {
          const code = String(ph.prodcode || '');
          if (!freshPriceMap.has(code)) freshPriceMap.set(code, []);
          freshPriceMap.get(code).push(ph);
        }
        openSaleDetailsModal(rec, freshPriceMap, prodData || []);
      });
    });

    wrapEl.querySelectorAll('.sale-pay-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!canAccessPayments) {
          showToast('Access denied: Missing payments permission.', 'error');
          return;
        }
        const tno = btn.dataset.transno;
        const rec = rowByTransno.get(tno);
        const amounts = totalsAndPaidByTransno.get(tno) || { saleTotal: 0, paidTotal: 0 };
        if (rec) openPaymentBalanceModal(rec, amounts.saleTotal, amounts.paidTotal);
      });
    });

    wrapEl.querySelectorAll('.sale-delete-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const transno = btn.dataset.transno;
        if (!window.confirm(`Soft-delete sale ${transno}?`)) return;
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: delErr } = await supabaseClient
          .from('sales')
          .update(applyStampIfAllowed({ is_deleted: true }, stampValue))
          .eq('transno', transno);

        if (delErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = delErr.message || 'Soft delete failed.';
          }
          showToast(delErr.message || 'Soft delete failed.', 'error');
          return;
        }

        const { error: detDelErr } = await supabaseClient
          .from('salesdetail')
          .update(applyStampIfAllowed({ is_deleted: true }, stampValue))
          .eq('transno', transno);

        salesState.lastNotice = detDelErr
          ? `Soft-deleted sale ${transno}, but line-item archive warning: ${detDelErr.message}`
          : `Soft-deleted sale ${transno}.`;
        showToast(salesState.lastNotice, detDelErr ? 'error' : 'success');
        await refreshAllKpis();
        await renderSalesRows();
      });
    });

    wrapEl.querySelectorAll('.sale-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const transno = btn.dataset.transno;
        const stampValue = `${activeEmail} @ ${new Date().toISOString()}`;
        const { error: resErr } = await supabaseClient
          .from('sales')
          .update(applyStampIfAllowed({ is_deleted: false }, stampValue))
          .eq('transno', transno);

        if (resErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = resErr.message || 'Restore failed.';
          }
          showToast(resErr.message || 'Restore failed.', 'error');
          return;
        }

        const { error: detResErr } = await supabaseClient
          .from('salesdetail')
          .update(applyStampIfAllowed({ is_deleted: false }, stampValue))
          .eq('transno', transno);

        salesState.lastNotice = detResErr
          ? `Restored sale ${transno}, but line-item restore warning: ${detResErr.message}`
          : `Restored sale ${transno}.`;
        showToast(salesState.lastNotice, detResErr ? 'error' : 'success');
        await refreshAllKpis();
        await renderSalesRows();
      });
    });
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
    const canViewPrice = hasPriceRight('view');
    panelDescription.textContent = MODULE_CONFIG.sales.desc;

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

    const debouncedSearch = debounce(() => renderSalesRows(), 220);
    document.getElementById('sale-search-input')?.addEventListener('input', (e) => {
      salesState.search = e.target.value;
      debouncedSearch();
    });
    document.getElementById('sale-status-filter')?.addEventListener('change', (e) => {
      salesState.lifecycle = e.target.value;
      renderSalesRows();
    });
    document.getElementById('sale-add-btn')?.addEventListener('click', async () => {
      const [{ data: custData }, { data: empData }, { data: prodData }, { data: priceData }] = await Promise.all([
        supabaseClient.from('customer').select('custno, custname, payterm').eq('is_deleted', false).limit(300),
        supabaseClient.from('employee').select('empno, lastname, firstname').eq('is_deleted', false).limit(300),
        supabaseClient.from('product').select('prodcode, description, unit').eq('is_deleted', false).limit(300),
        canViewPrice
          ? supabaseClient.from('pricehist').select('*').eq('is_deleted', false).order('effdate', { ascending: false }).limit(1000)
          : Promise.resolve({ data: [] }),
      ]);
      const priceByProdcode = new Map();
      for (const ph of priceData || []) {
        const code = String(ph.prodcode || '');
        if (!priceByProdcode.has(code)) priceByProdcode.set(code, []);
        priceByProdcode.get(code).push(ph);
      }
      openNewSaleModal(custData || [], empData || [], prodData || [], priceByProdcode);
    });

    await renderSalesRows();
  }

  // ---------------- REPORTS MODULE (7 BUSINESS REPORTS + PRINT/PDF + AUDIT LOG) ----------------
  let reportState = {
    reportKey: 'product_master',
    dateFrom: '',
    dateTo: '',
    topN: 10,
    auditTableFilter: 'ALL',
    auditActionFilter: 'ALL',
  };

  let latestExportSnapshot = {
    cols: [],
    rows: [],
    reportKey: 'product_master',
  };

  async function renderReportsOutput() {
    const token = nextRenderToken();
    const wrapEl = document.getElementById('rep-table-wrap');
    const isSuperadmin = currentRole === 'superadmin';
    const topN = Math.max(1, Number(reportState.topN) || 10);

    if (wrapEl) {
      wrapEl.innerHTML = '<p class="ledger-empty-copy">Generating report...</p>';
    }

    let reportCols = [];
    let reportRows = [];
    let deniedJobHistory = false;

    if (reportState.reportKey === 'product_master') {
      const [{ data: prods, error: pErr }, { data: prices, error: phErr }] = await Promise.all([
        supabaseClient.from('product').select('*').eq('is_deleted', false).order('prodcode', { ascending: true }),
        hasPriceRight('view')
          ? supabaseClient.from('pricehist').select('*').eq('is_deleted', false).order('effdate', { ascending: false })
          : Promise.resolve({ data: [], error: null }),
      ]);
      if (token !== renderToken) return;
      if (pErr || phErr) {
        if (wrapEl) {
          wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading product master report: ${escapeHtml((pErr || phErr).message)}</p>`;
        }
        return;
      }
      const pMap = new Map();
      for (const ph of prices || []) {
        if (!pMap.has(String(ph.prodcode))) pMap.set(String(ph.prodcode), []);
        pMap.get(String(ph.prodcode)).push(ph);
      }
      reportCols = ['prodcode', 'description', 'unit', 'current_price', 'effdate'];
      reportRows = (prods || []).map((p) => {
        const cur = hasPriceRight('view') ? resolveCurrentPriceEntry(pMap.get(String(p.prodcode)) || []) : null;
        return {
          prodcode: p.prodcode,
          description: p.description || '',
          unit: p.unit || '',
          current_price: cur ? formatPhp(cur.unitprice) : '—',
          effdate: cur?.effdate || '—',
        };
      });
    } else if (reportState.reportKey === 'active_employees' || reportState.reportKey === 'all_employees') {
      let q = supabaseClient.from('employee').select('*').order('empno', { ascending: true });
      if (reportState.reportKey === 'active_employees') {
        q = q.eq('is_deleted', false);
      }
      const { data: emps, error: eErr } = await q;
      if (token !== renderToken) return;
      if (eErr) {
        if (wrapEl) {
          wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading employee report: ${escapeHtml(eErr.message)}</p>`;
        }
        return;
      }
      reportCols = ['empno', 'lastname', 'firstname', 'gender', 'hiredate', 'sepdate', 'status'];
      reportRows = (emps || []).map((e) => ({
        empno: e.empno,
        lastname: e.lastname || '',
        firstname: e.firstname || '',
        gender: String(e.gender || '').trim(),
        hiredate: e.hiredate || '',
        sepdate: e.sepdate || '',
        status: e.is_deleted ? 'DELETED' : 'ACTIVE',
      }));
    } else if (reportState.reportKey === 'employee_job_history') {
      if (!hasJobHistoryRight()) {
        deniedJobHistory = true;
        if (wrapEl) {
          wrapEl.innerHTML = '<p class="ledger-empty-copy">Access denied: Missing jobhistory.view right.</p>';
        }
      } else {
        const { data: jh, error: jhErr } = await safeSelectTable(supabaseClient, 'jobhistory', (q) =>
          q.eq('is_deleted', false).order('effdate', { ascending: false })
        );
        if (token !== renderToken) return;
        if (jhErr) {
          if (wrapEl) {
            wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading job history report: ${escapeHtml(jhErr.message)}</p>`;
          }
          return;
        }
        reportCols = ['empno', 'effdate', 'deptcode', 'jobcode', 'salary'];
        reportRows = (jh || [])
          .filter(
            (r) =>
              (!reportState.dateFrom || String(r.effdate || '') >= reportState.dateFrom) &&
              (!reportState.dateTo || String(r.effdate || '') <= reportState.dateTo)
          )
          .map((r) => ({
            empno: r.empno,
            effdate: r.effdate || '',
            deptcode: r.deptcode || r.deptno || '—',
            jobcode: r.jobcode || r.jobno || '—',
            salary: r.salary !== null && r.salary !== undefined ? formatPhp(r.salary) : '—',
          }));
      }
    } else {
      const [
        { data: salesRows, error: sErr },
        { data: detailRows, error: sdErr },
        { data: priceRows },
        { data: custRows },
        { data: prodRows },
      ] = await Promise.all([
        supabaseClient.from('sales').select('*').eq('is_deleted', false),
        supabaseClient.from('salesdetail').select('*').eq('is_deleted', false),
        hasPriceRight('view')
          ? supabaseClient.from('pricehist').select('*').eq('is_deleted', false).order('effdate', { ascending: false })
          : Promise.resolve({ data: [] }),
        supabaseClient.from('customer').select('custno, custname'),
        supabaseClient.from('product').select('prodcode, description'),
      ]);
      if (token !== renderToken) return;
      if (sErr || sdErr) {
        if (wrapEl) {
          wrapEl.innerHTML = `<p class="ledger-empty-copy">Error loading sales report data: ${escapeHtml((sErr || sdErr).message)}</p>`;
        }
        return;
      }

      const filteredSales = (salesRows || []).filter((s) => {
        const dt = String(s.salesdate || '');
        if (reportState.dateFrom && dt < reportState.dateFrom) return false;
        if (reportState.dateTo && dt > reportState.dateTo) return false;
        return true;
      });

      const saleByTransno = new Map(filteredSales.map((s) => [String(s.transno), s]));
      const custNameByNo = new Map((custRows || []).map((c) => [String(c.custno), c.custname || '']));
      const prodDescByCode = new Map((prodRows || []).map((p) => [String(p.prodcode), p.description || '']));
      const priceMap = new Map();
      for (const ph of priceRows || []) {
        if (!priceMap.has(String(ph.prodcode))) priceMap.set(String(ph.prodcode), []);
        priceMap.get(String(ph.prodcode)).push(ph);
      }

      if (reportState.reportKey === 'top_customers') {
        const agg = new Map();
        for (const sd of detailRows || []) {
          const sale = saleByTransno.get(String(sd.transno));
          if (!sale) continue;
          const cno = String(sale.custno || 'UNKNOWN');
          const price = getPriceForProductOnDate(priceMap.get(String(sd.prodcode)) || [], sale.salesdate);
          const amt = (price ?? 0) * Number(sd.quantity || 0);
          agg.set(cno, (agg.get(cno) || 0) + amt);
        }
        reportCols = ['rank', 'custno', 'custname', 'total_sales'];
        reportRows = Array.from(agg.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, topN)
          .map(([cno, total], idx) => ({
            rank: idx + 1,
            custno: cno,
            custname: custNameByNo.get(cno) || '—',
            total_sales: formatPhp(total),
          }));
      } else if (reportState.reportKey === 'top_products') {
        const agg = new Map();
        for (const sd of detailRows || []) {
          const sale = saleByTransno.get(String(sd.transno));
          if (!sale) continue;
          const pcode = String(sd.prodcode || 'UNKNOWN');
          const qty = Number(sd.quantity || 0);
          const price = getPriceForProductOnDate(priceMap.get(pcode) || [], sale.salesdate);
          const amt = (price ?? 0) * qty;
          const prev = agg.get(pcode) || { qty: 0, amt: 0 };
          agg.set(pcode, { qty: prev.qty + qty, amt: prev.amt + amt });
        }
        reportCols = ['rank', 'prodcode', 'description', 'quantity_sold', 'total_sales'];
        reportRows = Array.from(agg.entries())
          .sort((a, b) => b[1].amt - a[1].amt)
          .slice(0, topN)
          .map(([pcode, info], idx) => ({
            rank: idx + 1,
            prodcode: pcode,
            description: prodDescByCode.get(pcode) || '—',
            quantity_sold: info.qty,
            total_sales: formatPhp(info.amt),
          }));
      } else if (reportState.reportKey === 'top_sales') {
        const totalsBySale = new Map();
        for (const sd of detailRows || []) {
          const sale = saleByTransno.get(String(sd.transno));
          if (!sale) continue;
          const price = getPriceForProductOnDate(priceMap.get(String(sd.prodcode)) || [], sale.salesdate);
          const amt = (price ?? 0) * Number(sd.quantity || 0);
          totalsBySale.set(String(sd.transno), (totalsBySale.get(String(sd.transno)) || 0) + amt);
        }
        reportCols = ['rank', 'transno', 'salesdate', 'custno', 'total_amount'];
        reportRows = filteredSales
          .map((s) => ({
            transno: s.transno,
            salesdate: s.salesdate || '',
            custno: s.custno || '—',
            total_amount: totalsBySale.get(String(s.transno)) || 0,
          }))
          .sort((a, b) => b.total_amount - a.total_amount)
          .slice(0, topN)
          .map((r, idx) => ({
            rank: idx + 1,
            transno: r.transno,
            salesdate: r.salesdate,
            custno: r.custno,
            total_amount: formatPhp(r.total_amount),
          }));
      }
    }

    const isTopReport = ['top_customers', 'top_products', 'top_sales'].includes(reportState.reportKey);
    latestExportSnapshot = {
      cols: deniedJobHistory ? [] : reportCols,
      rows: deniedJobHistory ? [] : reportRows,
      reportKey: reportState.reportKey,
    };

    if (wrapEl && !deniedJobHistory) {
      renderTable(wrapEl, reportRows, reportCols, currentRole, isTopReport ? topN : 50);
    }

    if (isSuperadmin) {
      const auditWrap = document.getElementById('rep-audit-wrap');
      let aQuery = supabaseClient.from('audit_log').select('*').order('action_at', { ascending: false }).limit(100);
      if (reportState.auditTableFilter !== 'ALL') {
        aQuery = aQuery.eq('table_name', reportState.auditTableFilter);
      }
      if (reportState.auditActionFilter !== 'ALL') {
        aQuery = aQuery.eq('action', reportState.auditActionFilter);
      }
      const { data: aData, error: aErr } = await aQuery;
      if (token !== renderToken) return;
      if (auditWrap) {
        if (aErr) {
          auditWrap.innerHTML = `<p class="ledger-empty-copy">Error loading audit log: ${escapeHtml(aErr.message)}</p>`;
        } else {
          renderTable(auditWrap, aData || [], MODULE_CONFIG.reports.columns, currentRole);
        }
      }
    }
  }

  async function renderReportsModule() {
    if (!supabaseClient) {
      panelDescription.textContent = 'Supabase client not initialized.';
      tableContainer.innerHTML = '';
      return;
    }

    const isSuperadmin = currentRole === 'superadmin';
    panelDescription.textContent = MODULE_CONFIG.reports.desc;

    tableContainer.innerHTML = `
      <div style="display:flex;flex-wrap:wrap;gap:0.55rem;align-items:center;justify-content:space-between;margin-bottom:0.85rem;">
        <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;">
          <select id="rep-type-select" style="padding:0.45rem 0.65rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.82rem;">
            <option value="product_master" ${reportState.reportKey === 'product_master' ? 'selected' : ''}>1. Product Master List</option>
            <option value="active_employees" ${reportState.reportKey === 'active_employees' ? 'selected' : ''}>2. Active Employees</option>
            <option value="all_employees" ${reportState.reportKey === 'all_employees' ? 'selected' : ''}>3. All Employees</option>
            <option value="employee_job_history" ${reportState.reportKey === 'employee_job_history' ? 'selected' : ''}>4. Employee Job History</option>
            <option value="top_customers" ${reportState.reportKey === 'top_customers' ? 'selected' : ''}>5. Top Customers</option>
            <option value="top_products" ${reportState.reportKey === 'top_products' ? 'selected' : ''}>6. Top Products</option>
            <option value="top_sales" ${reportState.reportKey === 'top_sales' ? 'selected' : ''}>7. Top Sales</option>
          </select>
          <input type="date" id="rep-date-from" value="${escapeHtml(reportState.dateFrom)}" title="From Date" style="padding:0.42rem 0.55rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.8rem;" />
          <input type="date" id="rep-date-to" value="${escapeHtml(reportState.dateTo)}" title="To Date" style="padding:0.42rem 0.55rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.8rem;" />
          <input type="number" id="rep-top-n" min="1" max="100" value="${escapeHtml(reportState.topN)}" title="Top N" style="width:74px;padding:0.42rem 0.55rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.8rem;" />
        </div>
        <div style="display:flex;gap:0.45rem;flex-wrap:wrap;">
          <button type="button" id="rep-print-pdf-btn" style="padding:0.45rem 0.8rem;border-radius:6px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;font-size:0.8rem;font-weight:500;cursor:pointer;">Print / Save PDF</button>
          <button type="button" id="rep-export-csv-btn" style="padding:0.45rem 0.8rem;border-radius:6px;border:1px solid #3B82F6;background:#172554;color:#BFDBFE;font-size:0.8rem;font-weight:500;cursor:pointer;">Export CSV</button>
        </div>
      </div>
      <div id="rep-table-wrap"><p class="ledger-empty-copy">Generating report...</p></div>
      ${
        isSuperadmin
          ? `
        <div style="margin-top:1.5rem;padding-top:1rem;border-top:1px solid #23252C;">
          <div style="display:flex;flex-wrap:wrap;gap:0.5rem;align-items:center;justify-content:space-between;margin-bottom:0.75rem;">
            <h3 style="margin:0;font-size:0.95rem;color:#F9FAFB;">Superadmin Audit Log Viewer</h3>
            <div style="display:flex;gap:0.5rem;flex-wrap:wrap;">
              <select id="rep-table-filter" style="padding:0.4rem 0.6rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.8rem;">
                <option value="ALL" ${reportState.auditTableFilter === 'ALL' ? 'selected' : ''}>All Tables</option>
                <option value="customer" ${reportState.auditTableFilter === 'customer' ? 'selected' : ''}>customer</option>
                <option value="product" ${reportState.auditTableFilter === 'product' ? 'selected' : ''}>product</option>
                <option value="pricehist" ${reportState.auditTableFilter === 'pricehist' ? 'selected' : ''}>pricehist</option>
                <option value="employee" ${reportState.auditTableFilter === 'employee' ? 'selected' : ''}>employee</option>
                <option value="sales" ${reportState.auditTableFilter === 'sales' ? 'selected' : ''}>sales</option>
                <option value="salesdetail" ${reportState.auditTableFilter === 'salesdetail' ? 'selected' : ''}>salesdetail</option>
                <option value="user_permission" ${reportState.auditTableFilter === 'user_permission' ? 'selected' : ''}>user_permission</option>
              </select>
              <select id="rep-action-filter" style="padding:0.4rem 0.6rem;border-radius:6px;border:1px solid #2A2D37;background:#0F1117;color:#F3F4F6;font-size:0.8rem;">
                <option value="ALL" ${reportState.auditActionFilter === 'ALL' ? 'selected' : ''}>All Actions</option>
                <option value="ADD" ${reportState.auditActionFilter === 'ADD' ? 'selected' : ''}>ADD</option>
                <option value="EDIT" ${reportState.auditActionFilter === 'EDIT' ? 'selected' : ''}>EDIT</option>
                <option value="DELETE" ${reportState.auditActionFilter === 'DELETE' ? 'selected' : ''}>DELETE</option>
                <option value="RESTORE" ${reportState.auditActionFilter === 'RESTORE' ? 'selected' : ''}>RESTORE</option>
              </select>
            </div>
          </div>
          <div id="rep-audit-wrap"><p class="ledger-empty-copy">Loading audit entries...</p></div>
        </div>
      `
          : ''
      }
    `;

    document.getElementById('rep-type-select')?.addEventListener('change', (e) => {
      reportState.reportKey = e.target.value;
      renderReportsOutput();
    });
    document.getElementById('rep-date-from')?.addEventListener('change', (e) => {
      reportState.dateFrom = e.target.value;
      renderReportsOutput();
    });
    document.getElementById('rep-date-to')?.addEventListener('change', (e) => {
      reportState.dateTo = e.target.value;
      renderReportsOutput();
    });
    document.getElementById('rep-top-n')?.addEventListener('change', (e) => {
      reportState.topN = Math.max(1, Math.min(100, Number(e.target.value) || 10));
      e.target.value = String(reportState.topN);
      renderReportsOutput();
    });
    document.getElementById('rep-print-pdf-btn')?.addEventListener('click', () => {
      window.print();
    });
    document.getElementById('rep-export-csv-btn')?.addEventListener('click', () => {
      const { cols, rows, reportKey } = latestExportSnapshot;
      if (!rows.length) {
        showToast('No report rows to export.', 'error');
        return;
      }
      const csvLines = [
        cols.map((c) => sanitizeCsvCell(c)).join(','),
        ...rows.map((r) => cols.map((c) => sanitizeCsvCell(r[c])).join(',')),
      ];
      const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${reportKey}-${todayIsoDate()}.csv`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('Report CSV exported.', 'success');
    });

    if (isSuperadmin) {
      document.getElementById('rep-table-filter')?.addEventListener('change', (e) => {
        reportState.auditTableFilter = e.target.value;
        renderReportsOutput();
      });
      document.getElementById('rep-action-filter')?.addEventListener('change', (e) => {
        reportState.auditActionFilter = e.target.value;
        renderReportsOutput();
      });
    }

    await renderReportsOutput();
  }

  // ---------------- RIGHTS & USER MANAGEMENT ----------------
  function openRightsDialog(user, currentRights, modulesCatalog) {
    document.getElementById('rights-modal-overlay')?.remove();

    const isTargetSuperadmin = normalizeRole(user?.role) === 'superadmin';
    const allCatalogRights = (modulesCatalog || []).flatMap((m) => m.rights || []);
    const selected = new Set(
      isTargetSuperadmin ? allCatalogRights : (currentRights || [])
    );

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
      <div style="display:flex;gap:0.5rem;margin-bottom:0.75rem;">
        <button type="button" id="rights-all-global-btn" style="padding:0.3rem 0.65rem;font-size:0.76rem;border-radius:5px;border:1px solid #059669;background:#064E3B;color:#A7F3D0;cursor:pointer;">Select All Modules</button>
        <button type="button" id="rights-none-global-btn" style="padding:0.3rem 0.65rem;font-size:0.76rem;border-radius:5px;border:1px solid #374151;background:#1F2937;color:#F9FAFB;cursor:pointer;">Clear All</button>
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

    function syncAllModules() {
      (modulesCatalog || []).forEach((mod) => syncModuleCheckbox(mod.key));
    }

    modal.querySelector('#rights-all-global-btn')?.addEventListener('click', () => {
      modal.querySelectorAll('.right-cb').forEach((cb) => {
        cb.checked = true;
      });
      syncAllModules();
    });

    modal.querySelector('#rights-none-global-btn')?.addEventListener('click', () => {
      modal.querySelectorAll('.right-cb').forEach((cb) => {
        cb.checked = false;
      });
      syncAllModules();
    });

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
    const token = nextRenderToken();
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
    if (token !== renderToken) return;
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
            <td style="padding:0.55rem 0.75rem;border-bottom:1px solid #181A20;font-size:0.82rem;color:#E5E7EB;white-space:nowrap;">
              <div style="display:inline-flex;align-items:center;gap:0.35rem;flex-wrap:nowrap;">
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
      <div style="overflow-x:auto;">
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
      </div>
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
        if (!r.ok || !d.ok) return setUmMsg(d.error || 'Name update failed.', true);
        await renderUserManagement();
        setUmMsg('Operator name updated.');
      });
    });

    const userById = new Map(users.map((u) => [String(u.user_id), u]));
    tableContainer.querySelectorAll('.um-rights-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const targetUser = userById.get(String(btn.dataset.id));
        if (!targetUser) return;
        const r = await fetch(`/api/admin/users/${targetUser.user_id}/rights`, {
          headers: { 'x-actor-email': activeEmail },
        });
        const d = await r.json();
        if (!r.ok || !d.ok) return setUmMsg(d.error || 'Unable to load rights.', true);
        openRightsDialog(targetUser, d.rights || [], d.catalog || catalog);
      });
    });
  }

  async function renderModule(moduleKey) {
    const token = nextRenderToken();
    const key = MODULE_CONFIG[moduleKey] ? moduleKey : 'overview';
    const cfg = MODULE_CONFIG[key];

    if (key === 'users' && !permState.canManageUsers) {
      moduleTitle.innerHTML = MODULE_CONFIG.overview.title;
      panelHeading.textContent = MODULE_CONFIG.overview.panel;
      panelTag.textContent = MODULE_CONFIG.overview.tag;
      panelDescription.textContent = 'Access to "users" is not granted for your account. Showing Executive Overview.';
      await renderModule('overview');
      return;
    }

    if (key !== 'overview' && key !== 'reports' && key !== 'users' && !permState.allowedModules.includes(key)) {
      moduleTitle.innerHTML = MODULE_CONFIG.overview.title;
      panelHeading.textContent = MODULE_CONFIG.overview.panel;
      panelTag.textContent = MODULE_CONFIG.overview.tag;
      panelDescription.textContent = `Access to "${key}" is not granted for your account. Showing Executive Overview.`;
      await renderModule('overview');
      return;
    }

    moduleTitle.innerHTML = cfg.title;
    panelHeading.textContent = cfg.panel;
    panelTag.textContent = cfg.tag;
    panelDescription.textContent = cfg.desc;

    const currentNavButtons = Array.from(document.querySelectorAll('.sidebar-link'));
    currentNavButtons.forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.module === key);
    });

    if (key === 'users') {
      await renderUserManagement();
      return;
    }

    if (key === 'customers') {
      await renderCustomerModule();
      return;
    }

    if (key === 'products') {
      await renderProductModule();
      return;
    }

    if (key === 'employees') {
      await renderEmployeeModule();
      return;
    }

    if (key === 'sales') {
      await renderSalesModule();
      return;
    }

    if (key === 'reports') {
      await renderReportsModule();
      return;
    }

    if (!supabaseClient || !cfg.source) {
      tableContainer.innerHTML = '<p class="ledger-empty-copy">No data source configured for this view.</p>';
      return;
    }

    const { data, error } = await supabaseClient
      .from(cfg.source)
      .select('*')
      .order('action_at', { ascending: false })
      .limit(25);

    if (token !== renderToken) return;

    if (error) {
      tableContainer.innerHTML = `<p class="ledger-empty-copy">Unable to load ${escapeHtml(cfg.source)}: ${escapeHtml(error.message)}</p>`;
      return;
    }

    renderTable(tableContainer, data || [], cfg.columns, currentRole);
  }

  function handleNavButtonClick(event) {
    const btn = event.currentTarget;
    const mod = btn?.dataset?.module;
    if (!mod) return;
    if (btn.tagName === 'A') {
      event.preventDefault();
    }
    renderModule(mod);
  }

  function bindNavListeners() {
    document.querySelectorAll('.sidebar-link').forEach((btn) => {
      btn.removeEventListener('click', handleNavButtonClick);
      btn.addEventListener('click', handleNavButtonClick);
    });
  }

  bindNavListeners();

  const usersNavBtn = document.querySelector('[data-module="users"]');
  if (usersNavBtn) {
    usersNavBtn.style.display = permState.canManageUsers ? '' : 'none';
    usersNavBtn.removeEventListener('click', handleNavButtonClick);
    usersNavBtn.addEventListener('click', handleNavButtonClick);
  }

  await refreshAllKpis();
  await renderModule('overview');

  if (signoutBtn) {
    signoutBtn.addEventListener('click', async () => {
      if (supabaseClient) {
        await supabaseClient.auth.signOut();
      }
      window.location.href = '../../index.html';
    });
  }
});