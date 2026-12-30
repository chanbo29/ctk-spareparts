import React, { useEffect, useState } from 'react'
import { Plus, Pencil, Trash2, X, Tag, Truck, ShieldCheck, Check, Save } from 'lucide-react'
import api from '../api/axios'
import { usePageHeader } from '../context/HeaderContext'
import { useAuth } from '../context/AuthContext'

const emptyCategory = { name: '' }
const emptySupplier = { name: '' }

const roleOrder = [
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'staff', label: 'Staff' },
]
const moduleLabels = {
  dashboard: 'Dashboard', transaction: 'Transaction', product: 'Product',
  inventory: 'Inventory', staff: 'Staff', settings: 'Settings',
  set_categories: 'Settings: Categories', set_suppliers: 'Settings: Suppliers', set_roles: 'Settings: Roles & Permissions',
}
// Features that only use some of the four actions: the rest are shown greyed out.
const moduleActions = {
  set_roles: { can_view: 'See the Roles & Permissions tab', can_edit: 'Change and save the permission matrix' },
}
const moduleOrder = ['dashboard', 'transaction', 'product', 'inventory', 'staff', 'settings', 'set_categories', 'set_suppliers', 'set_roles']

export default function Settings() {
  const { can } = useAuth()
  const showCats = can('set_categories', 'view')
  const showSups = can('set_suppliers', 'view')
  const showRoles = can('set_roles', 'view')
  const canEditRoles = can('set_roles', 'edit')
  const [tab, setTab] = useState(null)
  // Land on the first tab this role is allowed to see.
  useEffect(() => {
    const allowed = [showCats && 'categories', showSups && 'suppliers', showRoles && 'permissions'].filter(Boolean)
    if (!allowed.includes(tab)) setTab(allowed[0] || null)
  }, [showCats, showSups, showRoles, tab])

  const [categories, setCategories] = useState([])
  const [suppliers, setSuppliers] = useState([])

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [catForm, setCatForm] = useState(emptyCategory)
  const [supForm, setSupForm] = useState(emptySupplier)

  const [permRole, setPermRole] = useState('admin')
  const [permissions, setPermissions] = useState([])
  const [permLoading, setPermLoading] = useState(true)
  const [permSaving, setPermSaving] = useState(false)
  const [permSaved, setPermSaved] = useState(false)

  const loadCategories = async () => {
    const { data } = await api.get('/categories/')
    setCategories(data.results || data)
  }
  const loadSuppliers = async () => {
    const { data } = await api.get('/suppliers/')
    setSuppliers(data.results || data)
  }
  const loadPermissions = async () => {
    setPermLoading(true)
    try {
      const { data } = await api.get('/permissions/?page_size=100')
      setPermissions(data.results || data)
    } finally {
      setPermLoading(false)
    }
  }

  useEffect(() => {
    if (showCats) loadCategories()
    if (showSups) loadSuppliers()
    if (showRoles) loadPermissions()
  }, [showCats, showSups, showRoles])

  const openCreate = () => {
    setEditing(null)
    setCatForm(emptyCategory)
    setSupForm(emptySupplier)
    setModalOpen(true)
  }

  const openEdit = (item) => {
    setEditing(item)
    if (tab === 'categories') setCatForm({ name: item.name })
    else setSupForm({ name: item.name })
    setModalOpen(true)
  }

  const save = async (e) => {
    e.preventDefault()
    if (tab === 'categories') {
      if (editing) await api.patch(`/categories/${editing.id}/`, catForm)
      else await api.post('/categories/', catForm)
      loadCategories()
    } else {
      if (editing) await api.patch(`/suppliers/${editing.id}/`, supForm)
      else await api.post('/suppliers/', supForm)
      loadSuppliers()
    }
    setModalOpen(false)
  }

  const remove = async (item) => {
    if (!confirm(`Delete "${item.name}"?`)) return
    if (tab === 'categories') { await api.delete(`/categories/${item.id}/`); loadCategories() }
    else { await api.delete(`/suppliers/${item.id}/`); loadSuppliers() }
  }

  const togglePermission = (module, field) => {
    setPermissions((prev) => prev.map((p) => (
      p.role === permRole && p.module === module ? { ...p, [field]: !p[field] } : p
    )))
  }

  const savePermissions = async () => {
    setPermSaving(true)
    setPermSaved(false)
    try {
      const rowsForRole = permissions.filter((p) => p.role === permRole)
      await api.post('/permissions/bulk/', rowsForRole)
      setPermSaved(true)
      setTimeout(() => setPermSaved(false), 2000)
    } finally {
      setPermSaving(false)
    }
  }

  usePageHeader({
    title: 'Settings',
    subtitle: 'Manage categories, suppliers, and role permissions.',
    actions: tab && tab !== 'permissions' && can(tab === 'categories' ? 'set_categories' : 'set_suppliers', 'create') ? (
      <button className="primary-btn" onClick={openCreate}>
        <Plus size={16} /> Add {tab === 'categories' ? 'Category' : 'Supplier'}
      </button>
    ) : null,
  }, [tab])

  const rowsForCurrentRole = moduleOrder.map((m) => permissions.find((p) => p.role === permRole && p.module === m)).filter(Boolean)

  return (
    <>
      <style>{`
:root {
  --orange: #EA6C1F;
  --orange-light: #FFF1E6;
  --navy: #2B3467;
  --border: #ECEEF3;
  --bg: #F7F8FB;
  --green: #2ecc71;
  --red: #E74C3C;
}
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Segoe UI', Roboto, 'Kantumruy Pro', 'Noto Sans Khmer', Helvetica, Arial, sans-serif; background: var(--bg); color: #1e2233; }

.settings-tabs { display: flex; gap: 8px; margin-bottom: 16px; }
.settings-tab {
  font-family: inherit;
  display: inline-flex; align-items: center; gap: 8px; padding: 9px 18px; border-radius: 10px;
  font-size: 13.5px; font-weight: 600; cursor: pointer; border: 1px solid var(--border); background: #fff; color: #6a6f87;
}
.settings-tab.active { background: var(--orange); color: #fff; border-color: var(--orange); }

.panel { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px; flex: 1; min-width: 320px; }
.table-panel { padding: 8px 0; overflow-x: auto; }
.data-table { width: 100%; border-collapse: collapse; }
.data-table th { text-align: left; font-size: 12px; text-transform: uppercase; letter-spacing: .4px; color: #9aa0b4; padding: 12px 18px; border-bottom: 1px solid var(--border); }
.data-table td { padding: 13px 18px; border-bottom: 1px solid var(--border); font-size: 13.5px; color: #333850; }
.data-table tr:last-child td { border-bottom: none; }
.empty-row { text-align: center; color: #b5b9c9; padding: 30px !important; }
.row-actions { display: flex; gap: 8px; }
.row-actions button { border: none; background: var(--bg); border-radius: 8px; width: 30px; height: 30px; display: flex; align-items: center; justify-content: center; cursor: pointer; color: var(--navy); }
.row-actions button:hover { background: var(--orange-light); color: var(--orange); }
.muted { color: #b5b9c9; }

.primary-btn { display: inline-flex; align-items: center; gap: 6px; padding: 9px 16px; border-radius: 10px; font-size: 13.5px; font-weight: 600; cursor: pointer; border: 1px solid transparent; background: var(--orange); color: #fff; transition: background .15s; }
.primary-btn:hover { background: #d95f16; }
.primary-btn:disabled { opacity: .6; cursor: not-allowed; }
.ghost-btn { display: inline-flex; align-items: center; gap: 6px; padding: 9px 16px; border-radius: 10px; font-size: 13.5px; font-weight: 600; cursor: pointer; border: 1px solid var(--border); background: #fff; color: var(--navy); }

.modal-backdrop { position: fixed; inset: 0; background: rgba(20,22,40,.5); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 50; }
.modal { background: #fff; border-radius: 16px; width: 480px; max-width: 92vw; max-height: 88vh; overflow-y: auto; }
.modal-header { display: flex; justify-content: space-between; align-items: center; padding: 18px 22px; border-bottom: 1px solid var(--border); }
.modal-header h3 { margin: 0; font-size: 17px; color: var(--navy); }
.modal-header button { border: none; background: none; cursor: pointer; color: #9aa0b4; }
.modal-body { padding: 20px 22px; display: flex; flex-direction: column; gap: 14px; }
.modal-body.grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; }
.modal-body label { display: flex; flex-direction: column; gap: 6px; font-size: 12.5px; color: #6a6f87; font-weight: 600; }
.modal-body label.full { grid-column: 1 / -1; }
.modal-body input {
  padding: 9px 12px; border-radius: 8px; border: 1px solid var(--border); font-size: 13.5px; outline: none;
}
.modal-body input:focus { border-color: var(--orange); }
.modal-footer { display: flex; justify-content: flex-end; gap: 10px; padding: 16px 22px; border-top: 1px solid var(--border); }

/* PERMISSIONS TAB */
.perm-role-picker { display: flex; gap: 8px; margin-bottom: 18px; }
.perm-role-btn {
  display: inline-flex; align-items: center; gap: 7px; padding: 9px 18px; border-radius: 10px; border: 1.5px solid var(--border);
  background: #fff; color: #6a6f87; font-size: 13px; font-weight: 700; cursor: pointer; transition: all .15s;
}
.perm-role-btn.active { background: var(--orange-light); border-color: var(--orange); color: var(--orange); }
.perm-table th { text-align: center; }
.perm-table th:first-child { text-align: left; }
.perm-table td { text-align: center; }
.perm-table td:first-child { text-align: left; font-weight: 600; color: #0c0d13; }
.perm-checkbox {
  width: 22px; height: 22px; border-radius: 6px; border: 1.5px solid var(--border); background: #fff;
  display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: all .15s; color: transparent;
}
.perm-checkbox.checked { background: var(--orange); border-color: var(--orange); color: #fff; }
.perm-checkbox:hover { border-color: var(--orange); }
.perm-footer { display: flex; align-items: center; justify-content: flex-end; gap: 12px; padding: 16px 4px 0; }
.perm-saved-msg { font-size: 12.5px; color: var(--green); font-weight: 700; display: flex; align-items: center; gap: 5px; }

@media (max-width: 768px) {
  .settings-tabs { flex-wrap: wrap; }
  .settings-tab { flex: 1; justify-content: center; min-width: 120px; }
  .panel, .table-panel { padding: 14px; }
  .modal { width: 94vw; }
  .modal-body.grid-2 { grid-template-columns: 1fr; }
  .perm-role-picker { flex-wrap: wrap; }
  .perm-role-btn { flex: 1; justify-content: center; min-width: 90px; }

  .table-panel { overflow-x: visible; }
  .data-table, .data-table tbody, .data-table tr { display: block; width: 100%; }
  .data-table thead { display: none; }
  .data-table tr.data-row {
    border: 1px solid var(--border); border-radius: 12px; margin-bottom: 10px; padding: 4px 16px; background: #fff;
  }
  .data-table td {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 10px 0; border-bottom: 1px solid var(--border); white-space: normal; text-align: right !important;
  }
  .data-table tr.data-row td:last-child { border-bottom: none; }
  .data-table td::before {
    content: attr(data-label); font-size: 10.5px; font-weight: 700; color: #9aa0b4;
    text-transform: uppercase; letter-spacing: .3px; text-align: left; flex-shrink: 0;
  }
  .data-table td.row-actions { justify-content: flex-end; gap: 8px; }
  .data-table td.row-actions::before { display: none; }
}
      `}</style>

      <div className="settings-tabs">
        {showCats && (
          <button className={`settings-tab ${tab === 'categories' ? 'active' : ''}`} onClick={() => setTab('categories')}>
            <Tag size={15} /> Categories
          </button>
        )}
        {showSups && (
          <button className={`settings-tab ${tab === 'suppliers' ? 'active' : ''}`} onClick={() => setTab('suppliers')}>
            <Truck size={15} /> Suppliers
          </button>
        )}
        {showRoles && (
          <button className={`settings-tab ${tab === 'permissions' ? 'active' : ''}`} onClick={() => setTab('permissions')}>
            <ShieldCheck size={15} /> Roles & Permissions
          </button>
        )}
      </div>

      {tab === 'categories' && (
        <div className="panel table-panel">
          <table className="data-table">
            <thead><tr><th>Name</th><th>Products</th><th></th></tr></thead>
            <tbody>
              {categories.map((c) => (
                <tr key={c.id} className="data-row">
                  <td data-label="Name">{c.name}</td>
                  <td className="muted" data-label="Products">{c.product_count ?? '—'}</td>
                  <td className="row-actions" data-label="Actions">
                    {can('set_categories', 'edit') && <button onClick={() => openEdit(c)}><Pencil size={15} /></button>}
                    {can('set_categories', 'delete') && <button onClick={() => remove(c)}><Trash2 size={15} /></button>}
                  </td>
                </tr>
              ))}
              {categories.length === 0 && <tr><td colSpan={3} className="empty-row">No categories yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'suppliers' && (
        <div className="panel table-panel">
          <table className="data-table">
            <thead><tr><th>Name</th><th></th></tr></thead>
            <tbody>
              {suppliers.map((s) => (
                <tr key={s.id} className="data-row">
                  <td data-label="Name">{s.name}</td>
                  <td className="row-actions" data-label="Actions">
                    {can('set_suppliers', 'edit') && <button onClick={() => openEdit(s)}><Pencil size={15} /></button>}
                    {can('set_suppliers', 'delete') && <button onClick={() => remove(s)}><Trash2 size={15} /></button>}
                  </td>
                </tr>
              ))}
              {suppliers.length === 0 && <tr><td colSpan={2} className="empty-row">No suppliers yet.</td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'permissions' && (
        <div className="panel table-panel" style={{ padding: '20px 22px' }}>
          <div className="perm-role-picker">
            {roleOrder.map((r) => (
              <button key={r.value} className={`perm-role-btn ${permRole === r.value ? 'active' : ''}`} onClick={() => setPermRole(r.value)}>
                <ShieldCheck size={14} /> {r.label}
              </button>
            ))}
          </div>

          {permLoading ? (
            <p className="muted">Loading permissions…</p>
          ) : (
            <>
              <table className="data-table perm-table">
                <thead>
                  <tr><th>Module</th><th>View</th><th>Create</th><th>Edit</th><th>Delete</th></tr>
                </thead>
                <tbody>
                  {rowsForCurrentRole.map((p) => (
                    <tr key={p.module} className="data-row">
                      <td data-label="Module">{moduleLabels[p.module] || p.module}</td>
                      {['can_view', 'can_create', 'can_edit', 'can_delete'].map((field) => {
                        const limited = moduleActions[p.module]
                        const na = limited && !limited[field]
                        return (
                          <td key={field} data-label={field.replace('can_', '').replace(/^\w/, (c) => c.toUpperCase())}>
                            {na ? <span className="muted">—</span> : (
                              <div
                                className={`perm-checkbox ${p[field] ? 'checked' : ''}`}
                                title={limited ? limited[field] : undefined}
                                onClick={() => canEditRoles && togglePermission(p.module, field)}
                              >
                                <Check size={14} />
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="perm-footer">
                {permSaved && <span className="perm-saved-msg"><Check size={14} /> Saved</span>}
                <button className="primary-btn" onClick={savePermissions} disabled={permSaving || !canEditRoles} style={!canEditRoles ? { display: 'none' } : undefined}>
                  <Save size={15} /> {permSaving ? 'Saving…' : 'Save Changes'}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div className="modal-header">
              <h3>{editing ? 'Edit' : 'Add'} {tab === 'categories' ? 'Category' : 'Supplier'}</h3>
              <button type="button" onClick={() => setModalOpen(false)}><X size={18} /></button>
            </div>

            {tab === 'categories' ? (
              <div className="modal-body">
                <label>Name
                  <input required value={catForm.name} onChange={(e) => setCatForm({ ...catForm, name: e.target.value })} />
                </label>
              </div>
            ) : (
              <div className="modal-body">
                <label>Name
                  <input required value={supForm.name} onChange={(e) => setSupForm({ ...supForm, name: e.target.value })} />
                </label>
              </div>
            )}

            <div className="modal-footer">
              <button type="button" className="ghost-btn" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary-btn">Save</button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
