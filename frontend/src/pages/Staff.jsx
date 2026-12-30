import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Plus, Pencil, Trash2, KeyRound, Eye, EyeOff, X, Search, Users, ShieldCheck, UserCheck, ChevronDown,
  XCircle, Loader2, AlertTriangle, Mail, Phone, Briefcase,
} from 'lucide-react'
import api from '../api/axios'
import { usePageHeader } from '../context/HeaderContext'

const emptyForm = { username: '', password: '', full_name: '', first_name: '', last_name: '', email: '', role: 'staff', phone: '', position: '' }

/** Custom select with a fade/slide-in animated panel, portal-rendered so it's never clipped. */
function Dropdown({ icon: Icon, value, onChange, options, placeholder, compact }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const triggerRef = useRef(null)
  const panelRef = useRef(null)

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const panelHeight = Math.min(options.length * 36 + 12, 176)
    const spaceBelow = window.innerHeight - rect.bottom
    const openUp = spaceBelow < panelHeight + 12 && rect.top > panelHeight + 12
    setPos({ left: rect.left, width: rect.width, top: openUp ? rect.top - panelHeight - 6 : rect.bottom + 6, maxHeight: panelHeight })
  }, [open, options.length])

  useEffect(() => {
    function onClickOutside(e) {
      if (triggerRef.current?.contains(e.target)) return
      if (panelRef.current?.contains(e.target)) return
      setOpen(false)
    }
    function onScrollOrResize() { setOpen(false) }
    document.addEventListener('mousedown', onClickOutside)
    window.addEventListener('scroll', onScrollOrResize, true)
    window.addEventListener('resize', onScrollOrResize)
    return () => {
      document.removeEventListener('mousedown', onClickOutside)
      window.removeEventListener('scroll', onScrollOrResize, true)
      window.removeEventListener('resize', onScrollOrResize)
    }
  }, [])

  const selected = options.find((o) => String(o.value) === String(value))

  return (
    <div className={`dd ${compact ? 'dd-compact' : ''}`}>
      <button type="button" ref={triggerRef} className={`dd-trigger ${open ? 'open' : ''}`} onClick={() => setOpen((o) => !o)}>
        {Icon && <Icon size={14} />}
        <span className={`dd-value ${!selected ? 'placeholder' : ''}`}>{selected ? selected.label : placeholder}</span>
        <ChevronDown size={14} className={`dd-chevron ${open ? 'open' : ''}`} />
      </button>
      {open && pos && createPortal(
        <div ref={panelRef} className="dd-panel" style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}>
          {options.map((o) => (
            <div key={o.value} className={`dd-option ${String(o.value) === String(value) ? 'active' : ''}`} onClick={() => { onChange(o.value); setOpen(false) }}>
              {o.label}
            </div>
          ))}
        </div>,
        document.body
      )}
    </div>
  )
}

function FieldLabel({ children, required }) {
  return (
    <div className="field-label-row">
      <span>{children}</span>
      <span className={`field-badge ${required ? 'required' : 'optional'}`}>{required ? 'Required' : 'Optional'}</span>
    </div>
  )
}

function formatDate(iso) {
  if (!iso) return '—'
  return new Date(iso).toLocaleDateString('en-US', { day: '2-digit', month: 'short', year: 'numeric' })
}

const roleOptions = [
  { value: 'admin', label: 'Admin' },
  { value: 'manager', label: 'Manager' },
  { value: 'staff', label: 'Staff' },
]
const roleFilterOptions = [{ value: '', label: 'All Roles' }, ...roleOptions]

export default function Staff() {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [roleFilter, setRoleFilter] = useState('')

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [pwTarget, setPwTarget] = useState(null)
  const [pwForm, setPwForm] = useState({ next: '', confirm: '' })
  const [pwShow, setPwShow] = useState(false)
  const [pwError, setPwError] = useState('')
  const [pwSaving, setPwSaving] = useState(false)
  const [pwDone, setPwDone] = useState('')

  const openPassword = (s) => {
    setPwTarget(s); setPwForm({ next: '', confirm: '' }); setPwShow(false); setPwError(''); setPwDone('')
  }
  const submitPassword = async (e) => {
    e.preventDefault()
    if (pwForm.next.length < 6) return setPwError('Password must be at least 6 characters.')
    if (pwForm.next !== pwForm.confirm) return setPwError('Passwords do not match.')
    setPwSaving(true); setPwError('')
    try {
      const { data } = await api.post(`/staff/${pwTarget.id}/set-password/`, { new_password: pwForm.next })
      setPwDone(data.detail || 'Password updated.')
    } catch (err) {
      setPwError(err.response?.data?.detail || 'Could not change the password.')
    } finally {
      setPwSaving(false)
    }
  }

  const hasFilters = !!(search || roleFilter)

  const load = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      const { data } = await api.get(`/staff/?${params.toString()}`)
      let results = data.results || data
      if (roleFilter) results = results.filter((s) => s.role === roleFilter)
      setItems(results)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [search, roleFilter])

  const clearFilters = () => { setSearch(''); setRoleFilter('') }

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setSaveError('')
    setShowPassword(false)
    setModalOpen(true)
  }

  const openEdit = (s) => {
    setEditing(s)
    setForm({
      username: s.user?.username || '', password: '', first_name: s.user?.first_name || '', last_name: s.user?.last_name || '',
      email: s.user?.email || '', role: s.role, phone: s.phone || '', position: s.position || '',
    })
    setSaveError('')
    setModalOpen(true)
  }

  const save = async (e) => {
    e.preventDefault()
    setSaveError('')
    setSaving(true)
    try {
      if (editing) {
        await api.patch(`/staff/${editing.id}/`, { role: form.role, phone: form.phone, position: form.position })
      } else {
        const nameParts = form.full_name.trim().split(/\s+/)
        const payload = {
          username: form.username, password: form.password, role: form.role,
          first_name: nameParts[0] || '', last_name: nameParts.slice(1).join(' '),
        }
        await api.post('/staff/', payload)
      }
      setModalOpen(false)
      load()
    } catch (err) {
      const data = err.response?.data
      const firstError = data && typeof data === 'object' ? Object.values(data)[0] : null
      setSaveError((Array.isArray(firstError) ? firstError[0] : firstError) || 'Could not save this staff member. Please check the fields and try again.')
    } finally {
      setSaving(false)
    }
  }

  const confirmAndDelete = async () => {
    if (!confirmDelete) return
    setDeleting(true)
    try {
      await api.delete(`/staff/${confirmDelete.id}/`)
      setConfirmDelete(null)
      load()
    } finally {
      setDeleting(false)
    }
  }

  usePageHeader({
    title: 'Staff',
    subtitle: 'Manage staff accounts and roles.',
    actions: <button className="add-btn" onClick={openCreate}><Plus size={16} /> Add Staff</button>,
  }, [])

  const totalCount = items.length
  const activeCount = items.filter((s) => s.is_active_staff).length
  const adminCount = items.filter((s) => s.role === 'admin').length

  return (
    <>
      <style>{`
:root {
  --orange: #EA6C1F;
  --orange-light: #FFF1E6;
  --navy: #2B3467;
  --border: #ECEEF3;
  --bg: #F7F8FB;
  --green: #1e9e57;
  --red: #E74C3C;
}
* { box-sizing: border-box; }
body { margin: 0; font-family: 'Segoe UI', Roboto, 'Kantumruy Pro', 'Noto Sans Khmer', Helvetica, Arial, sans-serif; background: var(--bg); color: #1e2233; }

.add-btn { display: inline-flex; align-items: center; gap: 6px; padding: 10px 22px; border-radius: 10px; font-size: 13.5px; font-weight: 700; cursor: pointer; border: none; background: var(--orange); color: #fff; transition: background .15s, transform .1s; }
.add-btn:hover { background: #d95f16; transform: translateY(-1px); }

.stats-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-bottom: 18px; }
.stat-card { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px; display: flex; align-items: center; justify-content: space-between; transition: box-shadow .15s, transform .15s; }
.stat-card:hover { box-shadow: 0 10px 24px rgba(30,34,60,.06); transform: translateY(-2px); }
.stat-label { color: #8a8fa3; font-size: 13.5px; margin-bottom: 8px; }
.stat-value { font-size: 26px; font-weight: 800; color: var(--navy); }
.stat-icon { width: 46px; height: 46px; border-radius: 13px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.stat-icon.orange { background: var(--orange); color: #fff; box-shadow: 0 6px 16px rgba(234,108,31,.28); }
.stat-icon.green { background: #e8f8ee; color: var(--green); }
.stat-icon.navy { background: var(--navy); color: #fff; box-shadow: 0 6px 16px rgba(43,52,103,.25); }

.toolbar { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 10px 14px; position: relative; z-index: 10; }
.search-box { display: flex; align-items: center; gap: 8px; padding: 8px 14px; border: 1px solid var(--border); border-radius: 10px; background: #FBFBFD; margin-left: auto; transition: border-color .15s; min-width: 220px; }
.search-box:focus-within { border-color: var(--orange); background: #fff; }
.search-box svg { color: #9aa0b4; flex-shrink: 0; }
.search-box input { border: none; outline: none; font-size: 13.5px; width: 220px; background: transparent; }
.clear-filters-btn { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; color: #9aa0b4; font-size: 12.5px; font-weight: 600; cursor: pointer; padding: 6px 4px; transition: color .15s; }
.clear-filters-btn:hover { color: var(--orange); }
.spin-icon { animation: spin 0.8s linear infinite; color: var(--orange); }
@keyframes spin { to { transform: rotate(360deg); } }

.panel { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px; flex: 1; min-width: 320px; }
.table-panel { padding: 8px 0; position: relative; overflow-x: auto; }
.data-table { width: 100%; border-collapse: collapse; }
.data-table th { text-align: left; font-size: 11.5px; text-transform: uppercase; letter-spacing: .4px; color: #9aa0b4; padding: 12px 18px; border-bottom: 1px solid var(--border); white-space: nowrap; }
.data-table td { padding: 13px 18px; border-bottom: 1px solid var(--border); font-size: 13.5px; color: #333850; white-space: nowrap; }
.data-table tbody tr { transition: background .1s; animation: rowFadeIn .25s ease-out; }
.data-table tbody tr:hover { background: #FAFAFD; }
.data-table tr:last-child td { border-bottom: none; }
@keyframes rowFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
.mono { font-family: 'Courier New', monospace; font-size: 12.5px; color: #6a6f87; }
.name-cell { font-weight: 600; color: #0c0d13; }
.muted { color: #b5b9c9; }

.badge { display: inline-flex; align-items: center; gap: 5px; padding: 4px 11px; border-radius: 20px; font-size: 11.5px; font-weight: 700; }
.badge .dot { width: 6px; height: 6px; border-radius: 50%; }
.badge-ok { background: #e8f8ee; color: var(--green); }
.badge-ok .dot { background: var(--green); }
.badge-warn { background: var(--orange-light); color: var(--orange); }
.badge-warn .dot { background: var(--orange); }
.badge-muted { background: #F0F1F5; color: #8a8fa3; }
.badge-muted .dot { background: #b5b9c9; }

.row-actions { display: inline-flex; align-items: center; gap: 4px; background: var(--bg); border-radius: 10px; padding: 4px 5px; }
.row-actions button { border: none; background: transparent; border-radius: 7px; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; cursor: pointer; color: #8a8fa3; transition: background .15s, color .15s, transform .1s; }
.row-actions button:hover { background: #fff; box-shadow: 0 1px 4px rgba(30,34,60,.1); transform: translateY(-1px); color: #2f6fed; }
.row-actions button.act-delete:hover { color: var(--red); }

.empty-state-block { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 56px 20px; color: #b5b9c9; }
.empty-state-block h4 { margin: 0; color: #6a6f87; font-size: 14.5px; }
.empty-state-block p { margin: 0; font-size: 13px; }
.empty-row { text-align: center; padding: 0 !important; }

.loading-overlay { position: absolute; inset: 0; background: rgba(255,255,255,.6); display: flex; align-items: center; justify-content: center; z-index: 5; }

@keyframes shimmer { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
.skeleton-bar { display: inline-block; height: 12px; width: 100%; border-radius: 6px; background: linear-gradient(90deg, #eef0f4 25%, #f7f8fb 37%, #eef0f4 63%); background-size: 400% 100%; animation: shimmer 1.4s ease infinite; }

@keyframes ddOpen { from { opacity: 0; transform: translateY(-6px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
.dd { position: relative; width: 100%; }
.dd-trigger { width: 100%; display: flex; align-items: center; gap: 8px; padding: 11px 13px; border-radius: 12px; border: 1.5px solid var(--border); background: #FBFBFD; cursor: pointer; font-size: 13.5px; color: #1e2233; transition: border-color .15s, box-shadow .15s, background .15s; text-align: left; }
.dd-trigger:hover { border-color: #d8dbe6; }
.dd-trigger.open { border-color: var(--orange); background: #fff; box-shadow: 0 0 0 4px rgba(234,108,31,.12); }
.dd-trigger svg:first-child { color: #b5b9c9; flex-shrink: 0; }
.dd-value { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dd-value.placeholder { color: #c3c7d6; }
.dd-chevron { color: #9aa0b4; transition: transform .18s ease; flex-shrink: 0; }
.dd-chevron.open { transform: rotate(180deg); }
.dd-panel { background: #fff; border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 14px 32px rgba(30,34,60,.16); z-index: 200; overflow-y: auto; padding: 6px; animation: ddOpen .14s ease-out; transform-origin: top; }
.dd-option { padding: 8px 12px; border-radius: 8px; font-size: 13px; color: #333850; cursor: pointer; transition: background .1s, color .1s; }
.dd-option:hover { background: var(--orange-light); color: var(--orange); }
.dd-option.active { background: var(--orange); color: #fff; }
.dd-compact { width: auto; min-width: 150px; }
.dd-compact .dd-trigger { padding: 8px 12px; border-radius: 10px; background: #FBFBFD; font-size: 13.5px; }

.modal-backdrop { position: fixed; inset: 0; background: rgba(20,22,40,.5); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 50; }
@keyframes modalPop { from { opacity: 0; transform: scale(.97) translateY(6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
.modal-v2 { background: #fff; border-radius: 16px; width: 480px; max-width: 92vw; max-height: 88vh; overflow-y: auto; animation: modalPop .16s ease-out; }
.modal-v2-header { display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px 14px; }
.modal-icon { width: 36px; height: 36px; border-radius: 10px; background: var(--orange); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.modal-v2-heading { flex: 1; }
.modal-v2-heading h3 { margin: 0 0 1px; font-size: 15.5px; color: var(--navy); font-weight: 800; }
.modal-v2-heading p { margin: 0; font-size: 12px; color: #9aa0b4; }
.modal-close { border: none; background: none; cursor: pointer; color: #9aa0b4; margin-top: 2px; }
.modal-close:hover { color: var(--orange); }

.modal-body-v2 { padding: 2px 20px 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px 12px; max-height: 60vh; overflow-y: auto; }
.field.full { grid-column: 1 / -1; }
.field { display: flex; flex-direction: column; gap: 5px; }
.field-label-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; color: #333850; }
.field-badge { font-size: 9.5px; font-weight: 700; padding: 2px 8px; border-radius: 20px; letter-spacing: .2px; }
.field-badge.required { background: var(--orange-light); color: var(--orange); }
.field-badge.optional { background: #EEF0F5; color: #9aa0b4; }
.field input { width: 100%; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--border); font-size: 13px; outline: none; background: #fff; color: #1e2233; transition: border-color .15s; }
.field input:focus { border-color: var(--orange); }
.field input:disabled { background: var(--bg); color: #b5b9c9; cursor: not-allowed; }
.password-field-wrap { position: relative; display: flex; align-items: center; }
.password-field-wrap input { padding-right: 34px; }
.password-toggle-btn { position: absolute; right: 8px; border: none; background: none; color: #9aa0b4; cursor: pointer; display: flex; align-items: center; justify-content: center; padding: 4px; border-radius: 6px; transition: color .15s; }
.password-toggle-btn:hover { color: var(--orange); }

.locked-note { grid-column: 1 / -1; display: flex; align-items: center; gap: 8px; padding: 9px 12px; background: var(--bg); border-radius: 9px; font-size: 11.5px; color: #9aa0b4; }
.save-error-alert { grid-column: 1 / -1; display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; background: #FDECEC; border: 1px solid #F6C6C6; border-radius: 10px; color: #B3261E; font-size: 11.5px; }

.modal-actions-v2 { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px 18px; border-top: 1px solid var(--border); }
.cancel-btn-v2, .submit-btn-v2 { padding: 9px 18px; border-radius: 9px; font-weight: 700; font-size: 12.5px; cursor: pointer; border: none; transition: background .15s, transform .1s; }
.cancel-btn-v2 { background: #F0F1F5; color: #6a6f87; }
.cancel-btn-v2:hover { background: #E6E8EF; }
.submit-btn-v2 { background: var(--orange); color: #fff; }
.submit-btn-v2:hover { background: #d95f16; }
.submit-btn-v2:disabled { opacity: .6; cursor: not-allowed; }

.view-modal-v2 .modal-v2-heading p { font-size: 12px; color: #9aa0b4; margin-top: 1px; }
.view-modal-body { padding: 4px 20px 18px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; }
.view-row { display: flex; flex-direction: column; gap: 3px; }
.view-row.full { grid-column: 1 / -1; }
.view-row span.label { font-size: 11px; color: #9aa0b4; text-transform: uppercase; letter-spacing: .3px; }
.view-row span.value { font-size: 14px; color: var(--navy); font-weight: 600; display: flex; align-items: center; gap: 6px; }

.confirm-dialog { background: #fff; border-radius: 16px; width: 380px; max-width: 90vw; padding: 26px 24px 22px; text-align: center; animation: modalPop .16s ease-out; }
.confirm-icon { width: 44px; height: 44px; border-radius: 50%; background: #FDECEC; color: var(--red); display: flex; align-items: center; justify-content: center; margin: 0 auto 14px; }
.confirm-dialog h3 { margin: 0 0 8px; font-size: 16px; color: var(--navy); }
.confirm-dialog p { margin: 0 0 18px; font-size: 13px; color: #6a6f87; line-height: 1.5; }
.confirm-dialog p strong { color: #1e2233; }
.confirm-actions { display: flex; gap: 10px; }
.confirm-icon.pw-icon { background: #FFF1E7; color: var(--orange); }
.pw-field { margin-bottom: 10px; }
.pw-field input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: 1px solid #E3E5EE; border-radius: 9px; font-size: 13px; font-family: inherit; outline: none; }
.pw-field input:focus { border-color: var(--orange); }
.pw-success { background: #E7F7EE; color: #1E9E57; border-radius: 10px; padding: 10px 12px; font-size: 12.5px; font-weight: 600; margin-bottom: 16px; }
.delete-btn-confirm { flex: 1; padding: 10px; border-radius: 10px; font-weight: 700; font-size: 13px; cursor: pointer; border: none; background: var(--red); color: #fff; transition: background .15s; }
.delete-btn-confirm:hover { background: #c8382f; }
.delete-btn-confirm:disabled { opacity: .6; cursor: not-allowed; }

@media (max-width: 768px) {
  .stats-row { grid-template-columns: 1fr; gap: 12px; }
  .toolbar { flex-direction: column; align-items: stretch; }
  .dd-compact { width: 100%; min-width: 0; }
  .search-box { margin-left: 0; width: 100%; min-width: 0; }
  .search-box input { width: 100%; }
  .clear-filters-btn { align-self: flex-start; }
  .panel, .table-panel { padding: 14px; }
  .modal-v2 { width: 94vw; }
  .modal-body-v2, .view-modal-body { grid-template-columns: 1fr; }

  .table-panel { overflow-x: visible; }
  .data-table, .data-table tbody, .data-table tr { display: block; width: 100%; }
  .data-table thead { display: none; }
  .data-table tr.data-row {
    border: 1px solid var(--border); border-radius: 12px; margin-bottom: 10px; padding: 4px 16px; background: #fff;
  }
  .data-table td {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 10px 0; border-bottom: 1px solid var(--border); white-space: normal; text-align: right;
  }
  .data-table tr.data-row td:last-child { border-bottom: none; }
  .data-table td::before {
    content: attr(data-label); font-size: 10.5px; font-weight: 700; color: #9aa0b4;
    text-transform: uppercase; letter-spacing: .3px; text-align: left; flex-shrink: 0;
  }
  .data-table td.actions-col { justify-content: flex-end; }
  .data-table td.actions-col::before { display: none; }
}
      `}</style>

      <div className="stats-row">
        <div className="stat-card">
          <div><div className="stat-label">Total Staff</div><div className="stat-value">{totalCount}</div></div>
          <div className="stat-icon orange"><Users size={22} /></div>
        </div>
        <div className="stat-card">
          <div><div className="stat-label">Active</div><div className="stat-value">{activeCount}</div></div>
          <div className="stat-icon green"><UserCheck size={22} /></div>
        </div>
        <div className="stat-card">
          <div><div className="stat-label">Admins</div><div className="stat-value">{adminCount}</div></div>
          <div className="stat-icon navy"><ShieldCheck size={22} /></div>
        </div>
      </div>

      <div className="toolbar">
        <Dropdown compact icon={ShieldCheck} value={roleFilter} onChange={setRoleFilter} options={roleFilterOptions} placeholder="Role" />
        {hasFilters && <button className="clear-filters-btn" onClick={clearFilters}><XCircle size={14} /> Clear</button>}
        <div className="search-box">
          {loading && search ? <Loader2 size={16} className="spin-icon" /> : <Search size={16} />}
          <input placeholder="Search username or name…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="panel table-panel">
        {loading && items.length > 0 && <div className="loading-overlay"><Loader2 size={22} className="spin-icon" /></div>}
        <table className="data-table">
          <thead>
            <tr><th>Username</th><th>Name</th><th>Role</th><th>Position</th><th>Phone</th><th>Status</th><th>Joined</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              Array.from({ length: 5 }).map((_, i) => (
                <tr key={`skeleton-${i}`}>
                  {Array.from({ length: 8 }).map((__, j) => (
                    <td key={j}><span className="skeleton-bar" style={{ width: j === 7 ? '30px' : '70%' }} /></td>
                  ))}
                </tr>
              ))
            ) : items.length === 0 ? (
              <tr><td colSpan={8} className="empty-row">
                <div className="empty-state-block">
                  <Users size={30} />
                  <h4>No staff found</h4>
                  <p>{hasFilters ? 'Try adjusting your filters or search.' : 'Add your first staff account to get started.'}</p>
                </div>
              </td></tr>
            ) : (
              items.map((s) => (
                <tr key={s.id} className="data-row">
                  <td className="mono" data-label="Username">{s.user?.username}</td>
                  <td className="name-cell" data-label="Name">{[s.user?.first_name, s.user?.last_name].filter(Boolean).join(' ') || <span className="muted">—</span>}</td>
                  <td data-label="Role"><span className={`badge ${s.role === 'admin' ? 'badge-warn' : 'badge-ok'}`}><span className="dot" />{s.role.charAt(0).toUpperCase() + s.role.slice(1)}</span></td>
                  <td data-label="Position">{s.position || <span className="muted">—</span>}</td>
                  <td data-label="Phone">{s.phone || <span className="muted">—</span>}</td>
                  <td data-label="Status"><span className={`badge ${s.is_active_staff ? 'badge-ok' : 'badge-muted'}`}><span className="dot" />{s.is_active_staff ? 'Active' : 'Inactive'}</span></td>
                  <td data-label="Joined">{formatDate(s.created_at)}</td>
                  <td className="actions-col" data-label="Actions">
                    <div className="row-actions">
                      <button title="View" onClick={() => setViewing(s)}><Eye size={13} /></button>
                      <button title="Edit" onClick={() => openEdit(s)}><Pencil size={13} /></button>
                      <button title="Change password" onClick={() => openPassword(s)}><KeyRound size={13} /></button>
                      <button title="Delete" className="act-delete" onClick={() => setConfirmDelete(s)}><Trash2 size={13} /></button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {viewing && (
        <div className="modal-backdrop" onClick={() => setViewing(null)}>
          <div className="modal-v2 view-modal-v2" onClick={(e) => e.stopPropagation()}>
            <div className="modal-v2-header">
              <div className="modal-icon"><Users size={17} /></div>
              <div className="modal-v2-heading">
                <h3>{[viewing.user?.first_name, viewing.user?.last_name].filter(Boolean).join(' ') || viewing.user?.username}</h3>
                <p>@{viewing.user?.username}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setViewing(null)}><X size={16} /></button>
            </div>
            <div className="view-modal-body">
              <div className="view-row"><span className="label">Role</span><span className="value"><ShieldCheck size={13} />{viewing.role.charAt(0).toUpperCase() + viewing.role.slice(1)}</span></div>
              <div className="view-row"><span className="label">Status</span><span className="value">{viewing.is_active_staff ? 'Active' : 'Inactive'}</span></div>
              <div className="view-row"><span className="label">Position</span><span className="value"><Briefcase size={13} />{viewing.position || '—'}</span></div>
              <div className="view-row"><span className="label">Phone</span><span className="value"><Phone size={13} />{viewing.phone || '—'}</span></div>
              <div className="view-row full"><span className="label">Email</span><span className="value"><Mail size={13} />{viewing.user?.email || '—'}</span></div>
              <div className="view-row full"><span className="label">Joined</span><span className="value">{formatDate(viewing.created_at)}</span></div>
            </div>
            <div className="modal-actions-v2">
              <button className="cancel-btn-v2" onClick={() => setViewing(null)}>Close</button>
              <button className="submit-btn-v2" onClick={() => { const s = viewing; setViewing(null); openEdit(s) }}>
                <Pencil size={12} style={{ marginRight: 6, verticalAlign: -1 }} /> Edit
              </button>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <form className="modal-v2" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div className="modal-v2-header">
              <div className="modal-icon">{editing ? <Pencil size={16} /> : <Plus size={17} />}</div>
              <div className="modal-v2-heading">
                <h3>{editing ? 'Edit Staff' : 'Add Staff'}</h3>
                <p>{editing ? 'Update role and contact details' : 'Create a new staff account'}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModalOpen(false)}><X size={16} /></button>
            </div>

            <div className="modal-body-v2">
              {saveError && <div className="save-error-alert"><AlertTriangle size={14} />{saveError}</div>}

              {editing ? (
                <>
                  <div className="locked-note"><AlertTriangle size={13} /> Username, password, and name can't be changed here.</div>
                  <div className="field">
                    <FieldLabel required>Role</FieldLabel>
                    <Dropdown icon={ShieldCheck} value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={roleOptions} placeholder="Select…" />
                  </div>
                  <div className="field">
                    <FieldLabel>Position</FieldLabel>
                    <input placeholder="e.g. Warehouse Lead" value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })} />
                  </div>
                  <div className="field full">
                    <FieldLabel>Phone</FieldLabel>
                    <input placeholder="e.g. 012 345 678" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                </>
              ) : (
                <>
                  <div className="field">
                    <FieldLabel required>Username</FieldLabel>
                    <input required value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
                  </div>
                  <div className="field">
                    <FieldLabel required>Full Name</FieldLabel>
                    <input required value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })} />
                  </div>
                  <div className="field">
                    <FieldLabel required>Password</FieldLabel>
                    <div className="password-field-wrap">
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required value={form.password}
                        onChange={(e) => setForm({ ...form, password: e.target.value })}
                      />
                      <button type="button" className="password-toggle-btn" onClick={() => setShowPassword((v) => !v)} tabIndex={-1}>
                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                      </button>
                    </div>
                  </div>
                  <div className="field">
                    <FieldLabel required>Role</FieldLabel>
                    <Dropdown icon={ShieldCheck} value={form.role} onChange={(v) => setForm({ ...form, role: v })} options={roleOptions} placeholder="Select…" />
                  </div>
                </>
              )}
            </div>

            <div className="modal-actions-v2">
              <button type="button" className="cancel-btn-v2" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="submit-btn-v2" disabled={saving}>{saving ? 'Saving…' : (editing ? 'Save Changes' : 'Create Staff')}</button>
            </div>
          </form>
        </div>
      )}

      {pwTarget && (
        <div className="modal-backdrop" onClick={() => setPwTarget(null)}>
          <form className="confirm-dialog pw-dialog" onClick={(e) => e.stopPropagation()} onSubmit={submitPassword}>
            <div className="confirm-icon pw-icon"><KeyRound size={20} /></div>
            <h3>Change password</h3>
            <p>Set a new password for <strong>{pwTarget.user?.username}</strong>.</p>
            {pwDone ? (
              <>
                <div className="pw-success">{pwDone}</div>
                <div className="confirm-actions"><button type="button" className="submit-btn-v2" style={{ flex: 1 }} onClick={() => setPwTarget(null)}>Done</button></div>
              </>
            ) : (
              <>
                {pwError && <div className="save-error-alert" style={{ textAlign: 'left' }}><AlertTriangle size={14} />{pwError}</div>}
                <div className="pw-field password-field-wrap">
                  <input type={pwShow ? 'text' : 'password'} placeholder="New password" autoFocus autoComplete="new-password"
                    value={pwForm.next} onChange={(e) => setPwForm({ ...pwForm, next: e.target.value })} />
                  <button type="button" className="password-toggle-btn" onClick={() => setPwShow((v) => !v)} tabIndex={-1}>
                    {pwShow ? <EyeOff size={15} /> : <Eye size={15} />}
                  </button>
                </div>
                <div className="pw-field">
                  <input type={pwShow ? 'text' : 'password'} placeholder="Confirm new password" autoComplete="new-password"
                    value={pwForm.confirm} onChange={(e) => setPwForm({ ...pwForm, confirm: e.target.value })} />
                </div>
                <div className="confirm-actions">
                  <button type="button" className="cancel-btn-v2" style={{ flex: 1 }} onClick={() => setPwTarget(null)}>Cancel</button>
                  <button type="submit" className="submit-btn-v2" style={{ flex: 1 }} disabled={pwSaving}>{pwSaving ? 'Saving…' : 'Update password'}</button>
                </div>
              </>
            )}
          </form>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-icon"><Trash2 size={20} /></div>
            <h3>Remove this staff member?</h3>
            <p><strong>{confirmDelete.user?.username}</strong> will lose access to CTK Spare Parts. This can't be undone.</p>
            <div className="confirm-actions">
              <button className="cancel-btn-v2" style={{ flex: 1 }} onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button className="delete-btn-confirm" onClick={confirmAndDelete} disabled={deleting}>{deleting ? 'Removing…' : 'Remove'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
