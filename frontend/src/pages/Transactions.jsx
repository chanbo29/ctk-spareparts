import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowDownToLine, ArrowUpFromLine, ArrowLeftRight, Activity, Search, Eye, Printer, ChevronDown,
  ChevronLeft, ChevronRight, FileText, Plus, X, Loader2, XCircle, Clock, Camera, Trash2, AlertTriangle,
} from 'lucide-react'
import api from '../api/axios'
import { usePageHeader } from '../context/HeaderContext'
import { exportExcel, BADGES } from '../utils/exportExcel'
import ScrollToTop from '../components/ScrollToTop'
import BarcodeScanner from '../components/BarcodeScanner'
import { findProductByBarcode } from '../utils/barcode'

const ALL_PAGE_SIZE = 5000
const pageSizeOptions = [
  { value: 20, label: '20 / page' },
  { value: 50, label: '50 / page' },
  { value: 100, label: '100 / page' },
  { value: 'all', label: 'Show All' },
]
const periodOptions = [
  { value: '', label: 'All Time' },
  { value: '1', label: 'Today' },
  { value: '7', label: 'This Week' },
  { value: '30', label: 'This Month' },
]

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
    setPos({
      left: rect.left,
      width: rect.width,
      top: openUp ? rect.top - panelHeight - 6 : rect.bottom + 6,
      maxHeight: panelHeight,
    })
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

function formatDateTime(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const yyyy = d.getFullYear()
  let h = d.getHours()
  const min = String(d.getMinutes()).padStart(2, '0')
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12; if (h === 0) h = 12
  return `${dd}/${mm}/${yyyy} ${h}:${min}${ampm}`
}
function formatDateOnly(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}
function formatTimeOnly(iso) {
  if (!iso) return '—'
  const d = new Date(iso)
  let h = d.getHours()
  const min = String(d.getMinutes()).padStart(2, '0')
  const ampm = h >= 12 ? 'PM' : 'AM'
  h = h % 12; if (h === 0) h = 12
  return `${h}:${min}${ampm}`
}
function isToday(iso) {
  const d = new Date(iso)
  const now = new Date()
  return d.getDate() === now.getDate() && d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
}

/** Groups raw transaction line-items sharing a batch_id into one receipt row. Items without a
 *  batch_id (e.g. created before this feature, or singly) each become their own one-item receipt. */
function groupIntoReceipts(rawItems) {
  const map = new Map()
  rawItems.forEach((t) => {
    const key = t.batch_id ? `b:${t.batch_id}` : `t:${t.id}`
    if (!map.has(key)) {
      map.set(key, { key, type: t.type, created_at: t.created_at, items: [], maxId: t.id })
    }
    const g = map.get(key)
    g.items.push(t)
    if (t.id > g.maxId) g.maxId = t.id
  })
  const groups = Array.from(map.values())
  groups.forEach((g) => { g.totalQty = g.items.reduce((s, it) => s + it.quantity, 0) })
  groups.sort((a, b) => b.maxId - a.maxId)
  return groups
}

function TransactionRow({ index, row, onChange, onRemove, canRemove, txType }) {
  const [query, setQuery] = useState(row.product ? `${row.product.name}` : '')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)

  // When a scan fills this row from outside, show the product name in the box.
  useEffect(() => { if (row.product) setQuery(row.product.name) }, [row.product])

  useEffect(() => {
    const t = setTimeout(async () => {
      if (!query || row.product) { setResults([]); return }
      const { data } = await api.get(`/products/?search=${encodeURIComponent(query)}&page_size=6`)
      setResults(data.results || data)
    }, 250)
    return () => clearTimeout(t)
  }, [query])

  useEffect(() => {
    function onClickOutside(e) { if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false) }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const pick = (p) => {
    onChange({ ...row, product: p })
    setQuery(p.name)
    setOpen(false)
  }

  return (
    <tr className="tx-row">
      <td className="no-col">{String(index + 1).padStart(2, '0')}</td>
      <td>
        <div className="row-product-combo" ref={wrapRef}>
          <input
            placeholder="Search Product/Barcode…"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => { setQuery(e.target.value); onChange({ ...row, product: null }); setOpen(true) }}
          />
          {open && results.length > 0 && (
            <div className="row-product-panel">
              {results.map((p) => (
                <div key={p.id} className="row-product-option" onClick={() => pick(p)}>
                  <span className="name-cell">{p.name}</span>
                  <span className="barcode-cell">{p.sku}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </td>
      <td className="tx-barcode-cell">{row.product ? row.product.sku : '—'}</td>
      <td className={`tx-stock-cell ${row.product && txType === 'SALE' && row.product.quantity < row.quantity ? 'low' : ''}`}>
        {row.product ? row.product.quantity : '—'}
      </td>
      <td>
        <div className="qty-stepper">
          <button type="button" onClick={() => onChange({ ...row, quantity: Math.max(1, row.quantity - 1) })}>−</button>
          <input type="number" min={1} value={row.quantity} onChange={(e) => onChange({ ...row, quantity: Math.max(1, Number(e.target.value) || 1) })} />
          <button type="button" onClick={() => onChange({ ...row, quantity: row.quantity + 1 })}>+</button>
        </div>
      </td>
      <td className="tx-remove-cell">
        {canRemove && <button type="button" className="row-remove-btn" onClick={onRemove}><X size={14} /></button>}
      </td>
    </tr>
  )
}

export default function Transactions() {
  const [items, setItems] = useState([])
  const [itemCount, setItemCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState('all')
  const [loading, setLoading] = useState(true)

  const [totalCount, setTotalCount] = useState(0)
  const [receiveQty, setReceiveQty] = useState(0)
  const [saleQty, setSaleQty] = useState(0)
  const [receiveToday, setReceiveToday] = useState(0)
  const [saleToday, setSaleToday] = useState(0)
  const [countToday, setCountToday] = useState(0)
  const [rankMap, setRankMap] = useState({})

  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('')
  const [periodFilter, setPeriodFilter] = useState('')
  const [sortDir, setSortDir] = useState('desc')

  const [modalOpen, setModalOpen] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [deleteReason, setDeleteReason] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [txType, setTxType] = useState('SALE')
  const [rows, setRows] = useState([{ key: 1, product: null, quantity: 1 }])
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const reportBtnRef = useRef(null)
  const nextRowKey = useRef(2)
  const [scannerOpen, setScannerOpen] = useState(false)
  const [scanInput, setScanInput] = useState('')
  const [scanMsg, setScanMsg] = useState(null)
  const scanInputRef = useRef(null)
  const scanMsgTimer = useRef(null)
  const rowsRef = useRef(rows)
  rowsRef.current = rows

  const hasFilters = !!(search || typeFilter || periodFilter)

  const buildParams = (extra = {}) => {
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (typeFilter) params.set('type', typeFilter)
    if (periodFilter) params.set('days', periodFilter)
    Object.entries(extra).forEach(([k, v]) => params.set(k, v))
    return params
  }

  const load = async () => {
    setLoading(true)
    try {
      const params = buildParams({ page_size: ALL_PAGE_SIZE, ordering: '-id' })
      const { data } = await api.get(`/transactions/?${params.toString()}`)
      const results = data.results || data
      const groups = groupIntoReceipts(results)
      setItemCount(groups.length)
      const effSize = pageSize === 'all' ? Math.max(groups.length, 1) : pageSize
      const start = (page - 1) * effSize
      setItems(groups.slice(start, start + effSize))
    } finally {
      setLoading(false)
    }
  }

  const loadStats = async () => {
    const { data } = await api.get(`/transactions/?page_size=${ALL_PAGE_SIZE}`)
    const all = data.results || data
    setTotalCount(groupIntoReceipts(all).length)
    setReceiveQty(all.filter((t) => t.type === 'RECEIVE').reduce((s, t) => s + t.quantity, 0))
    setSaleQty(all.filter((t) => t.type === 'SALE').reduce((s, t) => s + t.quantity, 0))
    const today = all.filter((t) => isToday(t.created_at))
    setReceiveToday(today.filter((t) => t.type === 'RECEIVE').reduce((s, t) => s + t.quantity, 0))
    setSaleToday(today.filter((t) => t.type === 'SALE').reduce((s, t) => s + t.quantity, 0))
    setCountToday(groupIntoReceipts(today).length)
  }

  const loadRankMap = async () => {
    const params = buildParams({ page_size: ALL_PAGE_SIZE, ordering: 'id' })
    const { data } = await api.get(`/transactions/?${params.toString()}`)
    const results = data.results || data
    const groups = groupIntoReceipts(results).sort((a, b) => a.maxId - b.maxId)
    const map = {}
    groups.forEach((g, idx) => { map[g.key] = idx + 1 })
    setRankMap(map)
  }

  useEffect(() => { loadStats(); loadRankMap() }, [])
  useEffect(() => { setPage(1) }, [search, typeFilter, periodFilter, pageSize])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [search, typeFilter, periodFilter, page, sortDir, pageSize])

  const typeFilterOptions = [
    { value: '', label: 'All Types' },
    { value: 'RECEIVE', label: 'Receive' },
    { value: 'SALE', label: 'Sale' },
  ]

  const clearFilters = () => { setSearch(''); setTypeFilter(''); setPeriodFilter('') }

  const openCreate = () => {
    setTxType('SALE')
    setRows([{ key: 1, product: null, quantity: 1 }])
    nextRowKey.current = 2
    setSaveError('')
    setScanInput('')
    setScanMsg(null)
    setModalOpen(true)
  }

  const addRow = () => {
    setRows((r) => [...r, { key: nextRowKey.current++, product: null, quantity: 1 }])
  }

  const updateRow = (key, updated) => {
    setRows((r) => r.map((row) => (row.key === key ? updated : row)))
  }

  const removeRow = (key) => {
    setRows((r) => r.filter((row) => row.key !== key))
  }

  const flashScanMsg = (m) => {
    setScanMsg(m)
    clearTimeout(scanMsgTimer.current)
    scanMsgTimer.current = setTimeout(() => setScanMsg(null), 3200)
  }

  /** A scanned barcode adds that product (or +1 if it is already in the list). */
  const handleScanCode = async (raw) => {
    const code = String(raw || '').trim()
    if (!code) return { ok: false, message: 'Empty barcode' }
    const product = await findProductByBarcode(code)
    if (!product) return { ok: false, message: `No product with barcode ${code}` }

    const current = rowsRef.current
    const existing = current.find((r) => r.product && r.product.id === product.id)
    let next
    let message
    if (existing) {
      const qty = existing.quantity + 1
      if (txType === 'SALE' && qty > product.quantity) {
        return { ok: false, message: `${product.name}: only ${product.quantity} in stock` }
      }
      next = current.map((r) => (r.key === existing.key ? { ...r, product, quantity: qty } : r))
      message = `${product.name} × ${qty}`
    } else {
      if (txType === 'SALE' && product.quantity < 1) {
        return { ok: false, message: `${product.name} is out of stock` }
      }
      const empty = current.find((r) => !r.product)
      next = empty
        ? current.map((r) => (r.key === empty.key ? { ...r, product, quantity: 1 } : r))
        : [...current, { key: nextRowKey.current++, product, quantity: 1 }]
      message = `${product.name} added`
    }
    rowsRef.current = next
    setRows(next)
    return { ok: true, message }
  }

  // Hand scanners type the code and press Enter; so does typing it by hand.
  const submitScanInput = async (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const code = scanInput
    if (scanBusy.current) return
    setScanInput('')
    if (!code.trim()) return
    let result = await handleScanCode(code)
    // Not an exact barcode? Fall back to the top suggestion for what was typed.
    if (!result.ok && scanResults.length) result = await handleScanCode(scanResults[0].sku)
    setScanResults([])
    flashScanMsg(result)
    scanInputRef.current?.focus()
  }

  // Auto-load: once typing/scanning pauses, an exact barcode match is added to the table
  // without needing Enter. Partial or unknown text is left alone (Enter still reports "not found").
  const scanBusy = useRef(false)
  const [scanResults, setScanResults] = useState([])
  const [scanSearching, setScanSearching] = useState(false)

  // Live suggestions while typing: show matching products under the scan bar.
  useEffect(() => {
    const q = scanInput.trim()
    if (!modalOpen || q.length < 1) { setScanResults([]); setScanSearching(false); return undefined }
    setScanSearching(true)
    let cancelled = false
    const t = setTimeout(async () => {
      try {
        const { data } = await api.get(`/products/?search=${encodeURIComponent(q)}&page_size=6`)
        if (!cancelled) setScanResults(data.results || data)
      } catch (err) {
        if (!cancelled) setScanResults([])
      } finally {
        if (!cancelled) setScanSearching(false)
      }
    }, 200)
    return () => { cancelled = true; clearTimeout(t) }
  }, [scanInput, modalOpen])

  const pickSuggestion = async (p) => {
    setScanInput('')
    setScanResults([])
    flashScanMsg(await handleScanCode(p.sku))
    scanInputRef.current?.focus()
  }
  useEffect(() => {
    const code = scanInput.trim()
    if (!modalOpen || code.length < 3) return undefined
    const t = setTimeout(async () => {
      if (scanBusy.current) return
      scanBusy.current = true
      try {
        const product = await findProductByBarcode(code)
        if (!product) return
        setScanInput((cur) => (cur.trim() === code ? '' : cur))
        flashScanMsg(await handleScanCode(code))
        scanInputRef.current?.focus()
      } catch (err) {
        /* ignore lookup errors while typing */
      } finally {
        scanBusy.current = false
      }
    }, 350)
    return () => clearTimeout(t)
  }, [scanInput, modalOpen])

  useEffect(() => {
    if (modalOpen && window.matchMedia?.('(pointer: fine)').matches) {
      const t = setTimeout(() => scanInputRef.current?.focus(), 120)
      return () => clearTimeout(t)
    }
    return undefined
  }, [modalOpen])

  const refreshAll = () => { load(); loadStats(); loadRankMap() }

  const openDeleteConfirm = (t) => {
    setConfirmDelete(t)
    setDeleteReason('')
    setDeleteError('')
  }

  const confirmAndDelete = async () => {
    if (!confirmDelete) return
    const reason = deleteReason.trim()
    if (!reason) {
      setDeleteError('Please enter a reason for deleting this transaction.')
      return
    }
    setDeleting(true)
    setDeleteError('')
    try {
      for (const item of confirmDelete.items) {
        await api.delete(`/transactions/${item.id}/`, { data: { reason } })
      }
      setConfirmDelete(null)
      refreshAll()
    } catch (err) {
      setDeleteError(err.response?.data?.detail || 'Could not delete this transaction.')
    } finally {
      setDeleting(false)
    }
  }

  const save = async (e) => {
    e.preventDefault()
    setSaveError('')
    const validRows = rows.filter((r) => r.product)
    if (validRows.length === 0) {
      setSaveError('Please search for and select at least one product.')
      return
    }
    setSaving(true)
    const batchId = `b${Date.now()}${Math.random().toString(36).slice(2, 8)}`
    try {
      for (const row of validRows) {
        const unitPrice = txType === 'RECEIVE' ? row.product.cost_price : row.product.sale_price
        await api.post('/transactions/', {
          type: txType, product: row.product.id, quantity: row.quantity, unit_price: unitPrice, batch_id: batchId,
        })
      }
      setModalOpen(false)
      refreshAll()
    } catch (err) {
      const data = err.response?.data
      const firstError = data && typeof data === 'object' ? Object.values(data)[0] : null
      setSaveError((Array.isArray(firstError) ? firstError[0] : firstError) || 'Could not save one or more transactions. Please check the fields and try again.')
    } finally {
      setSaving(false)
    }
  }

  const exportXlsx = async () => {
    setReportOpen(false)
    const params = buildParams({ page_size: ALL_PAGE_SIZE, ordering: sortDir === 'asc' ? 'id' : '-id' })
    const { data } = await api.get(`/transactions/?${params.toString()}`)
    const list = data.results || data
    await exportExcel({
      fileName: 'transactions', sheetName: 'Transactions', title: 'Transaction History',
      exportedBy: (() => { try { return JSON.parse(localStorage.getItem('user') || '{}').username || '' } catch { return '' } })(),
      columns: [
        { header: 'No', key: 'no', width: 7, align: 'center' },
        { header: 'Reference', key: 'ref', width: 16 },
        { header: 'Type', key: 'type', width: 13, align: 'center', badge: BADGES.type },
        { header: 'Product', key: 'product', width: 34 },
        { header: 'Barcode', key: 'sku', width: 16, mono: true },
        { header: 'Quantity', key: 'qty', width: 11, align: 'right', format: '#,##0' },
        { header: 'Unit Price', key: 'price', width: 13, align: 'right', format: '$#,##0.00' },
        { header: 'Total', key: 'total', width: 14, align: 'right', format: '$#,##0.00' },
        { header: 'Staff', key: 'staff', width: 14 },
        { header: 'Date', key: 'date', width: 20, align: 'center' },
      ],
      rows: list.map((t, i) => ({ no: i + 1, ref: t.reference_no, type: t.type, product: t.product_name, sku: t.product_sku, qty: Number(t.quantity) || 0, price: Number(t.unit_price) || 0, total: Number(t.total) || 0, staff: t.staff_name || '', date: formatDateTime(t.created_at) })),
      totals: [{ key: 'qty' }, { key: 'total' }],
    })
  }

  const exportCsv = async () => {
    setReportOpen(false)
    const params = buildParams({ page_size: ALL_PAGE_SIZE, ordering: sortDir === 'asc' ? 'id' : '-id' })
    const { data } = await api.get(`/transactions/?${params.toString()}`)
    const rows = data.results || data
    const header = ['No', 'Reference', 'Type', 'Product', 'Barcode', 'Quantity', 'Unit Price', 'Total', 'Staff', 'Date']
    const csvRows = rows.map((t, idx) => [
      idx + 1, t.reference_no, t.type, t.product_name, t.product_sku, t.quantity, t.unit_price, t.total, t.staff_name || '', formatDateTime(t.created_at),
    ])
    const csv = [header, ...csvRows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'transactions.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const khmerPrintStyle = `
    body { font-family: 'Kantumruy Pro', 'Khmer OS Battambang', 'Noto Sans Khmer', Arial, sans-serif; padding: 32px; color: #000; max-width: 760px; margin: 0 auto; }
    h1 { text-align: center; font-size: 20px; margin: 24px 0 4px; }
    .sub { text-align: center; font-size: 13px; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
    th, td { border: 1px solid #000; padding: 3px 9px; font-size: 12.5px; }
    th { background: #f5f5f5; text-align: center; }
    td.center { text-align: center; }
    .summary-label { text-align: right; font-weight: bold; }
    .summary { display: flex; justify-content: flex-end; gap: 28px; font-size: 13px; margin-bottom: 40px; }
    .summary b { margin-left: 4px; }
    .sign-row { display: flex; justify-content: space-around; margin-top: 40px; text-align: center; font-size: 13px; }
    .sign-line { border-top: 1px solid #000; width: 160px; margin: 55px auto 6px; }
    @media print {
      @page { margin: 0; }
      body { padding: 18px; }
    }
  `



  const openPrintWindow = (title, bodyHtml) => {
    const win = window.open('', '_blank', 'width=760,height=880')
    if (!win) {
      alert('Your browser blocked the print window. Please allow popups for this site and try again.')
      return
    }
    win.document.write(`
      <html><head><title>${title}</title><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Kantumruy+Pro:wght@400;500;600;700&display=swap"><style>
        ${khmerPrintStyle}
        .print-controls { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 18px; background: #F7F8FB; border-bottom: 1px solid #ECEEF3; }
        .print-controls button { padding: 9px 18px; border-radius: 9px; font-weight: 700; font-size: 13px; cursor: pointer; border: none; }
        .print-btn { background: #EA6C1F; color: #fff; }
        .close-btn { background: #F0F1F5; color: #6a6f87; }
        @media print { .print-controls { display: none; } }
      </style></head>
      <body>
        <div class="print-controls">
          <button class="close-btn" onclick="window.close()">Close</button>
          <button class="print-btn" onclick="window.print()">Print</button>
        </div>
        ${bodyHtml}
        <script>
          window.onafterprint = () => window.close();
        </script>
      </body></html>
    `)
    win.document.close()
    win.focus()
  }

  const printHistory = async (forcedType) => {
    setReportOpen(false)
    const effectiveType = forcedType !== undefined ? forcedType : typeFilter
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (effectiveType) params.set('type', effectiveType)
    if (periodFilter) params.set('days', periodFilter)
    params.set('page_size', ALL_PAGE_SIZE)
    params.set('ordering', sortDir === 'asc' ? 'id' : '-id')
    const { data } = await api.get(`/transactions/?${params.toString()}`)
    const rows = data.results || data
    if (rows.length === 0) return

    const now = new Date()
    const dateLine = `ថ្ងៃទី ${now.getDate()} ខែ ${String(now.getMonth() + 1).padStart(2, '0')} ឆ្នាំ ${now.getFullYear()}`

    if (effectiveType === 'RECEIVE' || effectiveType === 'SALE') {
      const totalQty = rows.reduce((s, t) => s + t.quantity, 0)
      const title = effectiveType === 'RECEIVE' ? 'ប័ណ្ណស្នើបញ្ចូលគ្រឿងបន្លាស់' : 'ប័ណ្ណស្នើបើកគ្រឿងបន្លាស់'
      const rowsHtml = rows.map((t, i) => `
        <tr>
          <td class="center">${i + 1}</td><td>${t.product_name}</td><td class="center">${t.product_sku}</td>
          <td class="center">${t.product_unit || 'Pcs'}</td><td class="center">${t.quantity}</td><td></td>
        </tr>
      `).join('')
      openPrintWindow(title, `
        <h1>${title}</h1>
        <div class="sub">${dateLine}</div>
        <table>
          <thead><tr><th>ល.រ</th><th>បរិយាយមុខទំនិញ</th><th>លេខកូដ</th><th>ឯកតា</th><th>បរិមាណ</th><th>ចំណាំ</th></tr></thead>
          <tbody>
            ${rowsHtml}
            <tr>
              <td colspan="2" class="summary-label">មុខទំនិញសរុប</td><td class="center">${rows.length}</td>
              <td class="summary-label">បរិមាណសរុប</td><td class="center">${totalQty}</td><td></td>
            </tr>
          </tbody>
        </table>
        <div class="sign-row">
          <div>ផ្នែកជាង<div class="sign-line"></div>ហត្ថលេខា</div>
          <div>ប្រធានឃ្លាំង<div class="sign-line"></div>ហត្ថលេខា</div>
        </div>
      `)
      return
    }

    const receiveQtyTotal = rows.filter((t) => t.type === 'RECEIVE').reduce((s, t) => s + t.quantity, 0)
    const saleQtyTotal = rows.filter((t) => t.type === 'SALE').reduce((s, t) => s + t.quantity, 0)
    const rowsHtml = rows.map((t, i) => `
      <tr>
        <td class="center">${i + 1}</td><td>${t.product_name}</td><td class="center">${t.product_sku}</td>
        <td class="center">${t.type === 'RECEIVE' ? 'ទទួលចូល' : 'លក់ចេញ'}</td>
        <td class="center">${t.quantity}</td><td class="center">${formatDateOnly(t.created_at)}</td>
      </tr>
    `).join('')
    openPrintWindow('Transaction History', `
      <h1>បញ្ជីប្រវត្តិប្រតិបត្តិការស្តុក</h1>
      <div class="sub">${dateLine}</div>
      <table>
        <thead><tr><th>ល.រ</th><th>បរិយាយមុខទំនិញ</th><th>លេខកូដ</th><th>ប្រភេទ</th><th>បរិមាណ</th><th>កាលបរិច្ឆេទ</th></tr></thead>
        <tbody>${rowsHtml}</tbody>
      </table>
      <div class="summary">
        <span>ចំនួនប្រតិបត្តិការ<b>${rows.length}</b></span>
        <span>ទទួលចូលសរុប<b>${receiveQtyTotal}</b></span>
        <span>លក់ចេញសរុប<b>${saleQtyTotal}</b></span>
      </div>
      <div class="sign-row">
        <div>ផ្នែកជាង<div class="sign-line"></div>ហត្ថលេខា</div>
        <div>ប្រធានឃ្លាំង<div class="sign-line"></div>ហត្ថលេខា</div>
      </div>
    `)
  }

  const printReceipt = (group) => {
    const now = new Date(group.items[0].created_at)
    const dateLine = `ថ្ងៃទី ${now.getDate()} ខែ ${String(now.getMonth() + 1).padStart(2, '0')} ឆ្នាំ ${now.getFullYear()}`
    const title = group.type === 'RECEIVE' ? 'ប័ណ្ណស្នើបញ្ចូលគ្រឿងបន្លាស់' : 'ប័ណ្ណស្នើបើកគ្រឿងបន្លាស់'
    const rowsHtml = group.items.map((t, i) => `
      <tr>
        <td class="center">${i + 1}</td><td>${t.product_name}</td><td class="center">${t.product_sku}</td>
        <td class="center">${t.product_unit || 'Pcs'}</td><td class="center">${t.quantity}</td><td></td>
      </tr>
    `).join('')
    openPrintWindow(group.items[0].reference_no, `
      <h1>${title}</h1>
      <div class="sub">${dateLine}</div>
      <table>
        <thead><tr><th>ល.រ</th><th>បរិយាយមុខទំនិញ</th><th>លេខកូដ</th><th>ឯកតា</th><th>បរិមាណ</th><th>ចំណាំ</th></tr></thead>
        <tbody>
          ${rowsHtml}
          <tr>
            <td colspan="2" class="summary-label">មុខទំនិញសរុប</td><td class="center">${group.items.length}</td>
            <td class="summary-label">បរិមាណសរុប</td><td class="center">${group.totalQty}</td><td></td>
          </tr>
        </tbody>
      </table>
      <div class="sign-row">
        <div>ផ្នែកជាង<div class="sign-line"></div>ហត្ថលេខា</div>
        <div>ប្រធានឃ្លាំង<div class="sign-line"></div>ហត្ថលេខា</div>
      </div>
    `)
  }

  usePageHeader({
    title: 'Transaction',
    subtitle: 'Log and review all stock receive and sale transactions.',
    actions: (
      <>
        <div className="export-wrap" ref={reportBtnRef}>
          <button className="export-btn" onClick={() => setReportOpen((o) => !o)}>
            <FileText size={15} /> Report <ChevronDown size={13} />
          </button>
          {reportOpen && (
            <div className="export-menu">
              <div className="export-option" onClick={exportXlsx}>Export as Excel (.xlsx)</div>
              <div className="export-option" onClick={exportCsv}>Export as CSV</div>
              <div className="export-menu-divider" />
              <div className="export-option receive" onClick={() => printHistory('RECEIVE')}>
                <ArrowDownToLine size={13} /> Print Receive List
              </div>
              <div className="export-option sale" onClick={() => printHistory('SALE')}>
                <ArrowUpFromLine size={13} /> Print Sale List
              </div>
              <div className="export-option" onClick={() => printHistory('')}>Print Full History</div>
            </div>
          )}
        </div>
        <button className="add-btn" onClick={openCreate}><Plus size={16} /> Add</button>
      </>
    ),
  }, [reportOpen])

  const effectivePageSize = pageSize === 'all' ? ALL_PAGE_SIZE : pageSize
  const pageCount = Math.max(1, Math.ceil(itemCount / effectivePageSize))
  const rangeStart = itemCount === 0 ? 0 : (page - 1) * effectivePageSize + 1
  const rangeEnd = Math.min(page * effectivePageSize, itemCount)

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

.export-wrap { position: relative; }
.export-btn { display: inline-flex; align-items: center; gap: 6px; padding: 10px 16px; border-radius: 10px; font-size: 13.5px; font-weight: 600; cursor: pointer; border: 1px solid var(--border); background: #fff; color: var(--navy); }
.export-btn:hover { border-color: #d8dbe6; }
.export-menu { position: absolute; top: calc(100% + 6px); right: 0; background: #fff; border: 1px solid var(--border); border-radius: 10px; box-shadow: 0 14px 32px rgba(30,34,60,.16); z-index: 40; padding: 6px; min-width: 160px; animation: ddOpen .14s ease-out; }
.export-option { padding: 9px 12px; border-radius: 8px; font-size: 13px; color: #333850; cursor: pointer; display: flex; align-items: center; gap: 8px; }
.export-option.receive svg { color: var(--green); }
.export-option.sale svg { color: var(--red); }
.export-menu-divider { height: 1px; background: var(--border); margin: 5px 2px; }
.export-option:hover { background: var(--orange-light); color: var(--orange); }

.stats-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-bottom: 18px; }
.stat-card { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px; display: flex; align-items: center; justify-content: space-between; transition: box-shadow .15s, transform .15s; }
.stat-card:hover { box-shadow: 0 10px 24px rgba(30,34,60,.06); transform: translateY(-2px); }
.stat-label { color: #8a8fa3; font-size: 13.5px; margin-bottom: 8px; }
.stat-value-row { display: flex; align-items: baseline; gap: 8px; }
.stat-value { font-size: 26px; font-weight: 800; color: var(--navy); }
.stat-delta { font-size: 12px; color: #9aa0b4; font-weight: 600; }
.stat-icon { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; color: var(--orange); }

.toolbar { display: flex; align-items: center; gap: 10px; margin-bottom: 16px; flex-wrap: wrap; background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 10px 14px; position: relative; z-index: 10; }
.search-box { display: flex; align-items: center; gap: 8px; padding: 8px 14px; border: 1px solid var(--border); border-radius: 10px; background: #FBFBFD; margin-left: auto; transition: border-color .15s; min-width: 200px; }
.search-box:focus-within { border-color: var(--orange); background: #fff; }
.search-box svg { color: #9aa0b4; flex-shrink: 0; }
.search-box input { border: none; outline: none; font-size: 13.5px; width: 200px; background: transparent; }
.clear-filters-btn { display: inline-flex; align-items: center; gap: 6px; border: none; background: none; color: #9aa0b4; font-size: 12.5px; font-weight: 600; cursor: pointer; padding: 6px 4px; transition: color .15s; }
.clear-filters-btn:hover { color: var(--orange); }
.spin-icon { animation: spin 0.8s linear infinite; color: var(--orange); }
@keyframes spin { to { transform: rotate(360deg); } }

.panel { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px; flex: 1; min-width: 320px; }
.table-panel { padding: 8px 0 0; overflow-x: auto; position: relative; }
.data-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.col-no { width: 70px; }
.col-product { width: 22%; }
.col-qty { width: 15%; }
.col-type { width: 13%; }
.col-date { width: 14%; }
.col-time { width: 12%; }
.col-actions { width: 90px; }

.data-table thead th { text-align: center; font-size: 11.5px; text-transform: uppercase; letter-spacing: .4px; color: #9aa0b4; padding: 12px 16px; border-bottom: 1px solid var(--border); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.data-table th.no-col { color: var(--orange); text-align: center; }
.no-col-inner { display: flex; align-items: center; justify-content: center; gap: 4px; }

.data-table td { padding: 13px 16px; border-bottom: 1px solid var(--border); font-size: 13.5px; color: #14161f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center; }
.data-table td.no-col { text-align: center; }
.data-table td.product-cell { font-weight: 600; color: #0c0d13; }
.data-table td.product-cell .sku-sub { display: block; font-size: 11.5px; color: #9aa0b4; font-weight: 400; font-family: 'Courier New', monospace; }
.data-table td.qty-signed { font-weight: 700; }
.data-table td.qty-signed.receive { color: var(--green); }
.data-table td.qty-signed.sale { color: var(--red); }
.data-table tbody tr.data-row { animation: rowFadeIn .25s ease-out; transition: background .1s; }
.data-table tbody tr.data-row:hover { background: #FAFAFD; }
.data-table tr:last-child td { border-bottom: none; }
@keyframes rowFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

.type-badge { display: inline-flex; align-items: center; gap: 5px; padding: 4px 12px; border-radius: 20px; font-size: 11.5px; font-weight: 700; }
.type-badge .dot { width: 6px; height: 6px; border-radius: 50%; }
.type-badge.receive { background: #e8f8ee; color: var(--green); }
.type-badge.receive .dot { background: var(--green); }
.type-badge.sale { background: #FDECEC; color: var(--red); }
.type-badge.sale .dot { background: var(--red); }

.actions-col { text-align: center; overflow: visible; }
.row-actions { display: inline-flex; align-items: center; gap: 4px; background: var(--bg); border-radius: 10px; padding: 4px 5px; }
.row-actions button { border: none; background: transparent; border-radius: 7px; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; cursor: pointer; color: #8a8fa3; transition: background .15s, color .15s, transform .1s; }
.row-actions button:hover { background: #fff; box-shadow: 0 1px 4px rgba(30,34,60,.1); transform: translateY(-1px); color: #2f6fed; }
.row-actions button.act-delete-row:hover { color: var(--red); }

.empty-state-block { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; padding: 64px 20px; color: #b5b9c9; }
.empty-icon-badge { width: 56px; height: 56px; border-radius: 50%; background: var(--bg); display: flex; align-items: center; justify-content: center; color: #c3c7d6; margin-bottom: 6px; }
.empty-state-block h4 { margin: 0; color: #6a6f87; font-size: 14.5px; }
.empty-state-block p { margin: 0; font-size: 13px; }
.empty-add-btn { margin-top: 14px; padding: 9px 18px; }
.empty-row { text-align: center; padding: 0 !important; }

.loading-overlay { position: absolute; inset: 0; background: rgba(255,255,255,.6); display: flex; align-items: center; justify-content: center; border-radius: 16px; z-index: 5; animation: overlayFade .15s ease-out; }
@keyframes overlayFade { from { opacity: 0; } to { opacity: 1; } }

@keyframes shimmer { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
.skeleton-bar { display: inline-block; height: 12px; width: 100%; border-radius: 6px; background: linear-gradient(90deg, #eef0f4 25%, #f7f8fb 37%, #eef0f4 63%); background-size: 400% 100%; animation: shimmer 1.4s ease infinite; }

.pagination-bar { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px 6px; font-size: 12.5px; color: #9aa0b4; flex-wrap: wrap; gap: 10px; }
.pagination-left { display: flex; align-items: center; gap: 12px; }
.pagination-controls { display: flex; align-items: center; gap: 6px; }
.page-btn { border: 1px solid var(--border); background: #fff; width: 30px; height: 30px; border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center; color: var(--navy); transition: background .12s, opacity .12s; }
.page-btn:hover:not(:disabled) { background: var(--orange-light); color: var(--orange); }
.page-btn:disabled { opacity: .4; cursor: not-allowed; }
.page-label { font-weight: 600; color: var(--navy); padding: 0 4px; }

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
.modal { background: #fff; border-radius: 16px; width: 520px; max-width: 92vw; max-height: 88vh; overflow-y: auto; }

@keyframes modalPop { from { opacity: 0; transform: scale(.97) translateY(6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
.modal-v2 { width: 460px; animation: modalPop .16s ease-out; }
.modal-v2-header { display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px 14px; }
.modal-icon { width: 36px; height: 36px; border-radius: 10px; background: var(--orange); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; transition: background .15s; }
.modal-icon.receive { background: var(--green); }
.modal-icon.sale { background: var(--red); }
.modal-v2-heading { flex: 1; }
.modal-v2-heading h3 { margin: 0 0 1px; font-size: 15.5px; color: var(--navy); font-weight: 800; }
.modal-v2-heading p { margin: 0; font-size: 12px; color: #9aa0b4; }
.modal-close { border: none; background: none; cursor: pointer; color: #9aa0b4; margin-top: 2px; }
.modal-close:hover { color: var(--orange); }

.type-toggle { display: flex; gap: 8px; padding: 0 20px 14px; }
.type-toggle-btn { flex: 1; padding: 10px; border-radius: 10px; border: 1.5px solid var(--border); background: #fff; font-weight: 700; font-size: 13px; cursor: pointer; display: flex; align-items: center; justify-content: center; gap: 6px; color: #6a6f87; transition: all .15s; }
.type-toggle-btn.active.receive { background: #e8f8ee; border-color: var(--green); color: var(--green); }
.type-toggle-btn.active.sale { background: #FDECEC; border-color: var(--red); color: var(--red); }

.modal-body-v2 { padding: 2px 20px 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px 12px; max-height: 65vh; overflow-y: auto; overflow-x: visible; }
.field.full { grid-column: 1 / -1; }
.field { display: flex; flex-direction: column; gap: 5px; }
.field-label-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; color: #333850; }
.field-badge { font-size: 9.5px; font-weight: 700; padding: 2px 8px; border-radius: 20px; letter-spacing: .2px; }
.field-badge.required { background: var(--orange-light); color: var(--orange); }
.field-badge.optional { background: #EEF0F5; color: #9aa0b4; }

.save-error-alert { grid-column: 1 / -1; display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; background: #FDECEC; border: 1px solid #F6C6C6; border-radius: 10px; color: #B3261E; font-size: 11.5px; }

.field input { width: 100%; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--border); font-size: 13px; outline: none; background: #fff; color: #1e2233; transition: border-color .15s; }
.field input::placeholder { color: #c3c7d6; }
.field input:focus { border-color: var(--orange); }

.input-icon-wrap { position: relative; display: flex; align-items: center; }
.input-icon-wrap svg { position: absolute; left: 11px; color: #b5b9c9; pointer-events: none; z-index: 1; }
.input-icon-wrap input { padding-left: 32px; }

.product-combo { position: relative; }
.product-combo-panel { position: absolute; top: calc(100% + 4px); left: 0; right: 0; background: #fff; border: 1px solid var(--border); border-radius: 10px; box-shadow: 0 14px 32px rgba(30,34,60,.16); z-index: 60; max-height: 200px; overflow-y: auto; padding: 5px; animation: ddOpen .14s ease-out; }
.product-combo-option { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border-radius: 8px; cursor: pointer; }
.product-combo-option:hover { background: var(--orange-light); }
.product-combo-option .name-cell { font-size: 13px; color: #1e2233; font-weight: 600; }
.product-combo-option .barcode-cell { font-family: 'Courier New', monospace; font-size: 12px; color: #9aa0b4; }

.modal-actions-v2 { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 20px 18px; border-top: 1px solid var(--border); margin-top: 2px; }
.cancel-btn-v2, .submit-btn-v2 { padding: 8px 18px; border-radius: 9px; font-weight: 700; font-size: 12.5px; cursor: pointer; border: none; transition: background .15s, transform .1s; flex: none; }
.cancel-btn-v2:hover, .submit-btn-v2:hover { transform: translateY(-1px); }
.submit-btn-v2:disabled { opacity: .6; cursor: not-allowed; transform: none; }
.cancel-btn-v2 { background: #F0F1F5; color: #6a6f87; }
.cancel-btn-v2:hover { background: #E6E8EF; }
.submit-btn-v2 { background: var(--orange); color: #fff; }
.submit-btn-v2:hover { background: #d95f16; }
.submit-btn-v2.receive { background: var(--green); }
.submit-btn-v2.receive:hover { background: #188047; }
.submit-btn-v2.sale { background: var(--red); }
.submit-btn-v2.sale:hover { background: #d33a30; }

.view-modal-v3 { width: 560px; max-height: 88vh; animation: modalPop .16s ease-out; }
.view-modal-v3 .modal-v2-heading p { font-size: 12px; color: #9aa0b4; margin-top: 1px; }

.view-hero-row { display: flex; gap: 14px; padding: 4px 20px 18px; }
.view-hero-box {
  flex: 0 0 180px; border-radius: 14px; border: 1.5px solid var(--border); display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 10px; padding: 20px 10px;
}
.view-hero-box.receive { background: #F4FCF8; border-color: #cdeedc; }
.view-hero-box.sale { background: #FEF6F5; border-color: #f9d6d3; }
.view-hero-number { font-size: 34px; font-weight: 800; }
.view-hero-box.receive .view-hero-number { color: var(--green); }
.view-hero-box.sale .view-hero-number { color: var(--red); }
.view-hero-box .type-badge { background: rgba(255,255,255,.75); }

.view-info-list { flex: 1; display: flex; flex-direction: column; }
.view-info-list-row {
  display: flex; align-items: center; justify-content: space-between; padding: 10px 4px;
  border-bottom: 1px solid var(--border); font-size: 13px;
}
.view-info-list-row:last-child { border-bottom: none; }
.view-info-list-row span { color: #9aa0b4; }
.view-info-list-row strong { color: var(--navy); font-weight: 700; }

.view-modal-body-v3 { padding: 0 20px 16px; max-height: 40vh; overflow-y: auto; }
.view-items-table { width: 100%; border-collapse: collapse; }
.view-items-table th { text-align: left; font-size: 10.5px; color: #9aa0b4; text-transform: uppercase; letter-spacing: .3px; padding: 7px 8px; border-bottom: 1.5px solid var(--border); background: #fff; position: sticky; top: 0; }
.view-items-table th.num, .view-items-table td.num { text-align: right; }
.view-items-table td { padding: 9px 8px; font-size: 12.5px; color: #333850; border-bottom: 1px solid var(--border); transition: background .1s; }
.view-items-table tbody tr:hover td { background: var(--bg); }
.view-items-table tr:last-child td { border-bottom: none; }
.view-items-table td.item-no { color: #c3c7d6; font-weight: 700; width: 20px; }
.mono-cell { font-family: 'Courier New', monospace; font-size: 12px; color: #9aa0b4; }

@keyframes confirmPop { from { opacity: 0; transform: scale(.94) translateY(6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
.confirm-dialog { background: #fff; border-radius: 16px; width: 380px; max-width: 90vw; padding: 26px 24px 22px; text-align: center; animation: confirmPop .16s ease-out; }
.confirm-icon { width: 44px; height: 44px; border-radius: 50%; background: #FDECEC; color: var(--red); display: flex; align-items: center; justify-content: center; margin: 0 auto 14px; }
.confirm-dialog h3 { margin: 0 0 8px; font-size: 16px; color: var(--navy); }
.confirm-dialog p { margin: 0 0 16px; font-size: 13px; color: #6a6f87; line-height: 1.5; }
.confirm-dialog p strong { color: #1e2233; }
.confirm-reason-field { text-align: left; margin-bottom: 16px; }
.confirm-reason-field label { display: block; font-size: 12px; font-weight: 700; color: #333850; margin-bottom: 6px; }
.confirm-reason-field textarea {
  width: 100%; min-height: 64px; padding: 9px 11px; border-radius: 9px; border: 1px solid var(--border);
  font-size: 13px; outline: none; resize: vertical; font-family: inherit; transition: border-color .15s;
}
.confirm-reason-field textarea:focus { border-color: var(--red); }
.confirm-error { color: var(--red); font-size: 12px; margin: -10px 0 14px; text-align: left; }
.confirm-actions { display: flex; gap: 10px; }
.delete-btn-confirm {
  flex: 1; padding: 10px; border-radius: 10px; font-weight: 700; font-size: 13px; cursor: pointer;
  border: none; background: var(--red); color: #fff; transition: background .15s;
}
.delete-btn-confirm:hover { background: #c8382f; }
.delete-btn-confirm:disabled { opacity: .6; cursor: not-allowed; }

.tx-modal-wide { width: 620px; }
.tx-body { padding: 4px 20px 16px; }
.tx-error { margin-bottom: 12px; }

.scan-bar {
  display: flex; align-items: center; gap: 10px; padding: 10px 14px; border: 1.5px solid var(--border);
  border-radius: 12px; background: #FBFBFD; margin-bottom: 14px; transition: border-color .2s, background .2s;
}
.scan-bar.receive { border-color: #cdeedc; background: #F4FCF8; }
.scan-bar.sale { border-color: #f9d6d3; background: #FEF6F5; }
.scan-bar svg:first-child { color: #b5b9c9; flex-shrink: 0; }
.scan-bar input { flex: 1; border: none; outline: none; background: transparent; font-size: 13px; letter-spacing: .5px; color: #1e2233; }
.scan-bar input::placeholder { color: #aeb3c6; letter-spacing: 0; }
.scan-camera-btn { border: none; background: var(--navy); color: #fff; width: 34px; height: 34px; border-radius: 9px; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; transition: background .2s, transform .15s; }
.scan-camera-btn:hover { transform: scale(1.06); }
.scan-camera-btn:active { transform: scale(.94); }
.scan-suggest { margin: -6px 0 14px; border: 1px solid var(--border); border-radius: 12px; background: #fff; padding: 4px; max-height: 220px; overflow-y: auto; box-shadow: 0 6px 18px rgba(20,22,40,.06); }
.scan-suggest-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border-radius: 8px; cursor: pointer; }
.scan-suggest-item:hover { background: var(--orange-light); }
.scan-suggest-item .nm { font-size: 13px; font-weight: 600; color: #1e2233; }
.scan-suggest-item .meta { display: flex; gap: 10px; align-items: center; flex-shrink: 0; }
.scan-suggest-item .bc { font-family: 'Courier New', monospace; font-size: 11.5px; color: #9aa0b4; }
.scan-suggest-item .st { font-size: 11.5px; font-weight: 700; color: #1E9E57; }
.scan-suggest-item .st.zero { color: #C0392B; }
.scan-suggest-empty { padding: 10px; font-size: 12.5px; color: #9aa0b4; text-align: center; }
.scan-msg { margin: -6px 0 12px; padding: 8px 12px; border-radius: 10px; font-size: 12.5px; font-weight: 600; }
.scan-msg.ok { background: #E7F7EE; color: #1E9E57; }
.scan-msg.bad { background: #FDECEA; color: #C0392B; }
.scan-camera-btn.receive { background: var(--green); }
.scan-camera-btn.sale { background: var(--red); }

.tx-rows-table { width: 100%; border-collapse: collapse; }
.tx-rows-table thead th { text-align: left; font-size: 12px; font-weight: 700; color: var(--navy); padding: 8px 10px; border-bottom: 1.5px solid var(--border); }
.tx-rows-table thead th.no-col { width: 40px; }
.tx-rows-table tbody tr { transition: background .12s; border-radius: 8px; }
.tx-rows-table tbody tr:hover { background: #FAFAFD; }
.tx-rows-table tbody td { padding: 10px; border-bottom: 1px dashed var(--border); vertical-align: middle; }
.tx-rows-table tbody tr:last-child td { border-bottom: none; }
.tx-rows-table td.no-col { font-size: 13px; color: #9aa0b4; font-weight: 700; }
.tx-barcode-cell { font-family: 'Courier New', monospace; font-size: 12.5px; color: #9aa0b4; text-align: center; }
.tx-stock-cell { text-align: center; font-weight: 700; color: #333850; }
.tx-stock-cell.low { color: var(--red); }
.tx-remove-cell { width: 30px; }

.row-product-combo { position: relative; }
.row-product-combo input {
  width: 100%; padding: 8px 10px; border-radius: 8px; border: 1px solid var(--border); font-size: 13px; outline: none;
  background: #fff; color: #1e2233; transition: border-color .15s;
}
.row-product-combo input:focus { border-color: var(--orange); }
.row-product-panel {
  position: absolute; top: calc(100% + 4px); left: 0; right: 0; background: #fff; border: 1px solid var(--border);
  border-radius: 10px; box-shadow: 0 14px 32px rgba(30,34,60,.16); z-index: 80; max-height: 180px; overflow-y: auto;
  padding: 5px; animation: ddOpen .14s ease-out;
}
.row-product-option { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 9px; border-radius: 7px; cursor: pointer; transition: background .1s; }
.row-product-option:hover { background: var(--orange-light); }
.row-product-option .name-cell { font-size: 12.5px; color: #1e2233; font-weight: 600; }
.row-product-option .barcode-cell { font-family: 'Courier New', monospace; font-size: 11.5px; color: #9aa0b4; }

.qty-stepper { display: flex; align-items: center; gap: 6px; justify-content: center; }
.qty-stepper button {
  width: 24px; height: 24px; border-radius: 50%; border: 1px solid var(--border); background: #F0F1F5;
  color: var(--navy); font-weight: 700; cursor: pointer; display: flex; align-items: center; justify-content: center;
  transition: background .15s, color .15s, transform .1s;
}
.qty-stepper button:hover { background: var(--orange-light); color: var(--orange); transform: scale(1.08); }
.qty-stepper input {
  width: 40px; text-align: center; padding: 5px 4px; border-radius: 7px; border: 1px solid var(--border); font-size: 13px;
  outline: none; font-weight: 700;
}
.qty-stepper input:focus { border-color: var(--orange); }

.row-remove-btn { border: none; background: none; color: #c3c7d6; cursor: pointer; display: flex; align-items: center; justify-content: center; transition: color .15s, transform .1s; }
.row-remove-btn:hover { color: var(--red); transform: scale(1.15); }

.tx-row-footer { display: flex; align-items: center; justify-content: space-between; gap: 10px; margin-top: 4px; }
.add-more-btn {
  flex: 1; padding: 10px; border: 1.5px dashed var(--border); border-radius: 10px;
  background: none; color: var(--navy); font-weight: 700; font-size: 12.5px; letter-spacing: .3px; cursor: pointer;
  transition: border-color .15s, background .15s, color .15s;
}
.add-more-btn:hover { border-color: var(--orange); color: var(--orange); background: var(--orange-light); }
.tx-summary { font-size: 11.5px; color: #9aa0b4; font-weight: 600; white-space: nowrap; }

@media (max-width: 768px) {
  .stats-row { grid-template-columns: 1fr; gap: 12px; }
  .toolbar { flex-direction: column; align-items: stretch; }
  .dd-compact { width: 100%; min-width: 0; }
  .search-box { margin-left: 0; width: 100%; min-width: 0; }
  .search-box input { width: 100%; }
  .clear-filters-btn { align-self: flex-start; }
  .panel, .table-panel { padding: 14px; }
  .modal-v2, .tx-modal-wide, .view-modal-v3 { width: 94vw; }
  .modal-body-v2, .view-modal-body { grid-template-columns: 1fr; }
  .view-hero-row { flex-direction: column; }
  .tx-body { padding: 4px 12px 16px; overflow-x: auto; }
  .tx-rows-table { min-width: 480px; }

  .table-panel { overflow-x: visible; }
  .data-table, .data-table tbody, .data-table tr { display: block; width: 100%; min-width: 0; }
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
          <div>
            <div className="stat-label">Lifetime Receive</div>
            <div className="stat-value-row">
              <span className="stat-value">{receiveQty.toLocaleString()}</span>
              <span className="stat-delta">+{receiveToday} today</span>
            </div>
          </div>
          <div className="stat-icon"><ArrowDownToLine size={26} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Lifetime Sales</div>
            <div className="stat-value-row">
              <span className="stat-value">{saleQty.toLocaleString()}</span>
              <span className="stat-delta">-{saleToday} today</span>
            </div>
          </div>
          <div className="stat-icon"><ArrowUpFromLine size={26} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Live Activity</div>
            <div className="stat-value-row">
              <span className="stat-value">{totalCount.toLocaleString()}</span>
              <span className="stat-delta">{countToday} today</span>
            </div>
          </div>
          <div className="stat-icon"><Activity size={26} /></div>
        </div>
      </div>

      <div className="toolbar">
        <Dropdown compact icon={ArrowLeftRight} value={typeFilter} onChange={setTypeFilter} options={typeFilterOptions} placeholder="Type" />
        <Dropdown compact icon={Clock} value={periodFilter} onChange={setPeriodFilter} options={periodOptions} placeholder="All Time" />
        {hasFilters && (
          <button className="clear-filters-btn" onClick={clearFilters}><XCircle size={14} /> Clear</button>
        )}
        <div className="search-box">
          {loading && search ? <Loader2 size={16} className="spin-icon" /> : <Search size={16} />}
          <input placeholder="Search reference, product, barcode…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="panel table-panel">
        {loading && items.length > 0 && (
          <div className="loading-overlay"><Loader2 size={22} className="spin-icon" /></div>
        )}
        <table className="data-table">
          <colgroup>
            <col className="col-no" /><col className="col-product" /><col className="col-qty" />
            <col className="col-type" /><col className="col-date" /><col className="col-time" /><col className="col-actions" />
          </colgroup>
          <thead>
            <tr>
              <th className="no-col">
                <span className="no-col-inner">
                  № {totalCount === 0 ? '0' : hasFilters ? `${rangeStart}-${rangeEnd}` : `${totalCount}-1`}
                </span>
              </th>
              <th>Product</th><th>Total Quantity</th><th>Type</th><th>Date</th><th>Time</th><th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && items.length === 0 ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={`skeleton-${i}`}>
                  <td><span className="skeleton-bar" style={{ width: '20px' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '75%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '40%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '50px' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '55%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '45%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '60px' }} /></td>
                </tr>
              ))
            ) : (
              <>
                {items.map((g, idx) => (
                  <tr key={g.key} className="data-row">
                    <td className="no-col" data-label="No">
                      {hasFilters ? rangeEnd - idx : (rankMap[g.key] ?? '—')}
                    </td>
                    <td className="product-cell" data-label="Product">{g.items.length} Item{g.items.length === 1 ? '' : 's'}</td>
                    <td className={`qty-signed ${g.type === 'SALE' ? 'sale' : 'receive'}`} data-label="Total Quantity">
                      {g.type === 'SALE' ? '-' : '+'}{g.totalQty}
                    </td>
                    <td data-label="Type">
                      <span className={`type-badge ${g.type === 'SALE' ? 'sale' : 'receive'}`}>
                        <span className="dot" /> {g.type === 'SALE' ? 'Sale' : 'Receive'}
                      </span>
                    </td>
                    <td data-label="Date">{formatDateOnly(g.created_at)}</td>
                    <td data-label="Time">{formatTimeOnly(g.created_at)}</td>
                    <td className="actions-col" data-label="Actions">
                      <div className="row-actions">
                        <button title="View" onClick={() => setViewing(g)}><Eye size={13} /></button>
                        <button title="Print" onClick={() => printReceipt(g)}><Printer size={13} /></button>
                        <button title="Delete" className="act-delete-row" onClick={() => openDeleteConfirm(g)}><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && items.length === 0 && (
                  <tr><td colSpan={7} className="empty-row">
                    <div className="empty-state-block">
                      <div className="empty-icon-badge"><ArrowLeftRight size={24} /></div>
                      <h4>No transactions found</h4>
                      <p>{hasFilters ? 'Try adjusting your filters or search.' : 'Record a Receive or Sale to get started.'}</p>
                      {!hasFilters && (
                        <button className="add-btn empty-add-btn" onClick={openCreate}><Plus size={15} /> Add Transaction</button>
                      )}
                    </div>
                  </td></tr>
                )}
              </>
            )}
          </tbody>
        </table>

        {itemCount > 0 && (
          <div className="pagination-bar">
            <div className="pagination-left">
              <span>Showing {rangeStart}–{rangeEnd} of {itemCount}</span>
              <Dropdown compact value={pageSize} onChange={setPageSize} options={pageSizeOptions} placeholder="Page size" />
            </div>
            {pageSize !== 'all' && (
              <div className="pagination-controls">
                <button className="page-btn" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}><ChevronLeft size={15} /></button>
                <span className="page-label">Page {page} of {pageCount}</span>
                <button className="page-btn" disabled={page >= pageCount} onClick={() => setPage((p) => p + 1)}><ChevronRight size={15} /></button>
              </div>
            )}
          </div>
        )}
      </div>

      {viewing && (
        <div className="modal-backdrop" onClick={() => setViewing(null)}>
          <div className="modal view-modal-v3" onClick={(e) => e.stopPropagation()}>
            <div className="modal-v2-header">
              <div className="modal-icon"><ArrowLeftRight size={17} /></div>
              <div className="modal-v2-heading">
                <h3>Transaction #{rankMap[viewing.key] ?? viewing.maxId}</h3>
                <p>{formatDateTime(viewing.created_at)}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setViewing(null)}><X size={16} /></button>
            </div>

            <div className="view-hero-row">
              <div className={`view-hero-box ${viewing.type === 'RECEIVE' ? 'receive' : 'sale'}`}>
                <div className="view-hero-number">{viewing.type === 'SALE' ? '-' : '+'}{viewing.totalQty}</div>
                <span className={`type-badge ${viewing.type === 'SALE' ? 'sale' : 'receive'}`}>
                  <span className="dot" /> {viewing.type === 'SALE' ? 'Sale' : 'Receive'}
                </span>
              </div>
              <div className="view-info-list">
                <div className="view-info-list-row"><span>Date</span><strong>{formatDateOnly(viewing.created_at)}</strong></div>
                <div className="view-info-list-row"><span>Items</span><strong>{viewing.items.length} items</strong></div>
                <div className="view-info-list-row"><span>Total Qty</span><strong>{viewing.totalQty}</strong></div>
                <div className="view-info-list-row"><span>By</span><strong>{viewing.items[0].staff_name || '—'}</strong></div>
              </div>
            </div>

            <div className="view-modal-body-v3">
              <table className="view-items-table">
                <thead><tr><th>No</th><th>Product</th><th>Barcode</th><th>Stock</th><th className="num">Quantity</th></tr></thead>
                <tbody>
                  {viewing.items.map((it, i) => (
                    <tr key={it.id}>
                      <td className="item-no">{String(i + 1).padStart(2, '0')}</td>
                      <td>{it.product_name}</td>
                      <td className="mono-cell">{it.product_sku}</td>
                      <td className="num">{it.quantity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="modal-actions-v2">
              <button className="cancel-btn-v2" onClick={() => setViewing(null)}>Close</button>
              <button className="submit-btn-v2" onClick={() => printReceipt(viewing)}>
                <Printer size={13} style={{ marginRight: 6, verticalAlign: -1 }} /> Print
              </button>
              <button className="delete-btn-confirm" style={{ flex: 'none', padding: '10px 16px' }} onClick={() => { const g = viewing; setViewing(null); openDeleteConfirm(g) }}>
                <Trash2 size={13} style={{ marginRight: 6, verticalAlign: -1 }} /> Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-icon"><Trash2 size={20} /></div>
            <h3>Delete this {confirmDelete.items.length === 1 ? 'transaction' : 'receipt'}?</h3>
            <p>
              {confirmDelete.items.length === 1 ? (
                <><strong>{confirmDelete.items[0].reference_no}</strong> ({confirmDelete.type === 'RECEIVE' ? 'Receive' : 'Sale'} — {confirmDelete.items[0].product_name}, qty {confirmDelete.items[0].quantity})</>
              ) : (
                <><strong>{confirmDelete.items.length} items</strong> ({confirmDelete.type === 'RECEIVE' ? 'Receive' : 'Sale'} receipt)</>
              )} will be permanently removed, and the stock change{confirmDelete.items.length === 1 ? ' it made' : 's they made'} will be reversed.
            </p>
            <div className="confirm-reason-field">
              <label>Reason for deletion (required)</label>
              <textarea
                autoFocus
                placeholder="e.g. Entered by mistake, duplicate entry…"
                value={deleteReason}
                onChange={(e) => setDeleteReason(e.target.value)}
              />
            </div>
            {deleteError && <div className="confirm-error">{deleteError}</div>}
            <div className="confirm-actions">
              <button className="cancel-btn-v2" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button className="delete-btn-confirm" onClick={confirmAndDelete} disabled={deleting}>
                {deleting ? 'Deleting…' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <form className="modal modal-v2 tx-modal-wide" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div className="modal-v2-header">
              <div className={`modal-icon ${txType === 'RECEIVE' ? 'receive' : 'sale'}`}>
                {txType === 'RECEIVE' ? <ArrowDownToLine size={17} /> : <ArrowUpFromLine size={17} />}
              </div>
              <div className="modal-v2-heading">
                <h3>New Transaction</h3>
                <p>Scan or search products, then set quantities below</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModalOpen(false)}><X size={16} /></button>
            </div>

            <div className="type-toggle">
              <button type="button" className={`type-toggle-btn ${txType === 'RECEIVE' ? 'active receive' : ''}`} onClick={() => setTxType('RECEIVE')}>
                <ArrowDownToLine size={14} /> Receive
              </button>
              <button type="button" className={`type-toggle-btn ${txType === 'SALE' ? 'active sale' : ''}`} onClick={() => setTxType('SALE')}>
                <ArrowUpFromLine size={14} /> Sale
              </button>
            </div>

            <div className="tx-body">
              {saveError && <div className="save-error-alert tx-error">{saveError}</div>}

              <div className={`scan-bar ${txType === 'RECEIVE' ? 'receive' : 'sale'}`}>
                <Search size={16} />
                <input
                  ref={scanInputRef}
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  onKeyDown={submitScanInput}
                  placeholder="Scan a barcode or type a name / barcode…"
                  autoComplete="off"
                />
                <button type="button" className={`scan-camera-btn ${txType === 'RECEIVE' ? 'receive' : 'sale'}`} title="Scan with camera" onClick={() => setScannerOpen(true)}>
                  <Camera size={16} />
                </button>
              </div>
              {scanInput.trim().length >= 1 && (scanResults.length > 0 || !scanSearching) && (
                <div className="scan-suggest">
                  {scanResults.length === 0
                    ? <div className="scan-suggest-empty">No products match “{scanInput.trim()}”</div>
                    : scanResults.map((p) => (
                      <div key={p.id} className="scan-suggest-item" onMouseDown={(e) => e.preventDefault()} onClick={() => pickSuggestion(p)}>
                        <span className="nm">{p.name}</span>
                        <span className="meta"><span className="bc">{p.sku}</span><span className={`st ${p.quantity < 1 ? 'zero' : ''}`}>Stock {p.quantity}</span></span>
                      </div>
                    ))}
                </div>
              )}
              {scanMsg && <div className={`scan-msg ${scanMsg.ok === false ? 'bad' : 'ok'}`}>{scanMsg.message}</div>}

              <table className="tx-rows-table">
                <thead>
                  <tr><th className="no-col">No</th><th>Product</th><th>Barcode</th><th>Quantity</th><th /></tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <TransactionRow
                      key={row.key}
                      index={i}
                      row={row}
                      onChange={(updated) => updateRow(row.key, updated)}
                      onRemove={() => removeRow(row.key)}
                      canRemove={rows.length > 1}
                      txType={txType}
                    />
                  ))}
                </tbody>
              </table>

              <div className="tx-row-footer">
                <button type="button" className="add-more-btn" onClick={addRow}>+ Add more</button>
                <span className="tx-summary">
                  {rows.filter((r) => r.product).length} item{rows.filter((r) => r.product).length === 1 ? '' : 's'} · {rows.reduce((s, r) => s + (r.product ? r.quantity : 0), 0)} total qty
                </span>
              </div>
            </div>

            <div className="modal-actions-v2">
              <button type="button" className="cancel-btn-v2" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className={`submit-btn-v2 ${txType === 'RECEIVE' ? 'receive' : 'sale'}`} disabled={saving}>
                {saving ? 'Saving…' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}
      <BarcodeScanner
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onScan={handleScanCode}
        continuous
        title={txType === 'RECEIVE' ? 'Scan items to receive' : 'Scan items to sell'}
        accent={txType === 'RECEIVE' ? '#1E9E57' : '#E0453A'}
      />
      <ScrollToTop />
    </>
  )
}
