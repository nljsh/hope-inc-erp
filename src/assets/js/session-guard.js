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
    panel: 'Inventory & SKU Master',
    tag: 'PRODUCT_ACTIVE',
    desc: 'Active SKUs from product_active.',
    source: 'product_active',
    columns: ['prodcode', 'description', 'unit', 'stamp'],
  },
  employees: {
    title: 'Employee <em>Registries.</em>',
    panel: 'Personnel & Role Directory',
    tag: 'EMPLOYEE_ACTIVE',
    desc: 'Active personnel records from employee_active.',
    source: 'employee_active',
    columns: ['empno', 'lastname', 'firstname', 'gender', 'hiredate', 'sepdate'],
  },
  sales: {
    title: 'Sales <em>Ledgers.</em>',
    panel: 'Transaction & Invoice Ledger',
    tag: 'SALES',
    desc: 'Sales transactions from public.sales.',
    source: 'sales',
    columns: ['transno', 'salesdate', 'custno', 'empno', 'stamp'],
  },
  reports: {
    title: 'Operational <em>Reports.</em>',
    panel: 'Reporting & Export Ledger',
    tag: 'REPORTS',
    desc: 'Module reporting view gated by Reports module rights.',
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

function getColumnsForRole(columns, role) {
  const list = Array.isArray(columns) ? columns : [];
  if (canViewStampForRole(role)) {
    return list;
  }
  return list.filter((col) => String(col).toLowerCase() !== 'stamp');
}

function renderTable(container, rows, columns, role = 'user') {
  if (!container) return;
  const visibleColumns = getColumnsForRole(columns, role);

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

  function hasCustomerRight(action) {
    if (currentRole === 'superadmin' || currentRole === 'admin') return true;
    if (!userRightsSet.size) return true;
    return (
      userRightsSet.has(`customers.${action}`) ||
      userRightsSet.has(`customer.${action}`) ||
      userRightsSet.has(`customers.*`)
    );
  }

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

  async function refreshCustomerKpi() {
    const kpiEl = document.getElementById('kpi-customers');
    if (kpiEl) {
      kpiEl.textContent = String(await fetchCount(supabaseClient, 'customer_active'));
    }
  }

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

      closeModal();
      await refreshCustomerKpi();
      await renderCustomerModule();
    });
  }

  let customerState = {
    search: '',
    payterm: 'ALL',
    lifecycle: 'active',
  };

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
          <span id="cust-action-status" style="font-size:0.78rem;color:#6EE7B7;"></span>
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

    document.getElementById('cust-add-btn')?.addEventListener('click', () => {
      openCustomerFormModal(null);
    });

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
          .update({
            is_deleted: true,
            stamp: `${activeEmail} @ ${new Date().toISOString()}`,
          })
          .eq('custno', custno);

        if (delErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = delErr.message || 'Soft delete failed.';
          }
          return;
        }

        await refreshCustomerKpi();
        await renderCustomerModule();
        const updatedStatusEl = document.getElementById('cust-action-status');
        if (updatedStatusEl) {
          updatedStatusEl.style.color = '#FCA5A5';
          updatedStatusEl.textContent = `Soft-deleted ${custno}.`;
        }
      });
    });

    wrapEl.querySelectorAll('.cust-restore-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const custno = btn.dataset.custno;
        const { error: resErr } = await supabaseClient
          .from('customer')
          .update({
            is_deleted: false,
            stamp: `${activeEmail} @ ${new Date().toISOString()}`,
          })
          .eq('custno', custno);

        if (resErr) {
          if (statusEl) {
            statusEl.style.color = '#FCA5A5';
            statusEl.textContent = resErr.message || 'Restore failed.';
          }
          return;
        }

        await refreshCustomerKpi();
        await renderCustomerModule();
        const updatedStatusEl = document.getElementById('cust-action-status');
        if (updatedStatusEl) {
          updatedStatusEl.style.color = '#6EE7B7';
          updatedStatusEl.textContent = `Restored ${custno}.`;
        }
      });
    });
  }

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
        return;
      }

      closeModal();
      panelDescription.textContent = `Updated rights for ${user.email} (${checkedRights.length} assigned) and logged to audit_log.`;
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