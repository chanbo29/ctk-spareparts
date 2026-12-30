import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Database, Camera, Package, AlertTriangle, MapPin, Search, Eye, Pencil, ChevronDown, ChevronLeft,
  ChevronRight, Download, Plus, X, Loader2, Tag, Users, XCircle,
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
        <div
          ref={panelRef}
          className="dd-panel"
          style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight }}
        >
          {options.map((o) => (
            <div
              key={o.value}
              className={`dd-option ${String(o.value) === String(value) ? 'active' : ''}`}
              onClick={() => { onChange(o.value); setOpen(false) }}
            >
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

const emptyForm = {
  site: '', location: '', quantity: '',
}

export default function Inventory() {
  const [products, setProducts] = useState([])
  const [productCount, setProductCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState('all')
  const [loading, setLoading] = useState(true)

  const [totalCount, setTotalCount] = useState(0)
  const [totalQuantity, setTotalQuantity] = useState(0)
  const [lowStockCount, setLowStockCount] = useState(0)
  const [rankMap, setRankMap] = useState({})
  const [siteOptions, setSiteOptions] = useState([])

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [siteFilter, setSiteFilter] = useState('')
  const [sortDir, setSortDir] = useState('desc')
  const tbodyRef = useRef(null)
  const flipPositions = useRef(new Map())

  const [modalOpen, setModalOpen] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(emptyForm)
  const [selectedProduct, setSelectedProduct] = useState(null)
  const [productQuery, setProductQuery] = useState('')
  const [productResults, setProductResults] = useState([])
  const [productDropdownOpen, setProductDropdownOpen] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [exportOpen, setExportOpen] = useState(false)
  const exportBtnRef = useRef(null)
  const productSearchRef = useRef(null)
  const [scanTarget, setScanTarget] = useState(null) // 'search' (filter the list) or 'combo' (pick a product in the form)

  const hasFilters = !!(search || statusFilter || siteFilter)

  const buildParams = (extra = {}) => {
    const params = new URLSearchParams()
    params.set('in_stock', 'true')
    if (search) params.set('search', search)
    if (statusFilter === 'low') params.set('low_stock', 'true')
    if (statusFilter === 'good') params.set('low_stock', 'false')
    if (siteFilter) params.set('site', siteFilter)
    Object.entries(extra).forEach(([k, v]) => params.set(k, v))
    return params
  }

  const load = async () => {
    setLoading(true)
    try {
      const params = buildParams()
      if (page > 1) params.set('page', page)
      params.set('page_size', pageSize === 'all' ? ALL_PAGE_SIZE : pageSize)
      params.set('ordering', sortDir === 'asc' ? 'id' : '-id')
      const { data } = await api.get(`/products/?${params.toString()}`)
      const results = data.results || data
      setProducts(results)
      setProductCount(data.count ?? results.length)
    } finally {
      setLoading(false)
    }
  }

  const loadStats = async () => {
    const { data } = await api.get(`/products/?page_size=${ALL_PAGE_SIZE}&in_stock=true`)
    const all = data.results || data
    setTotalCount(data.count ?? all.length)
    setTotalQuantity(all.reduce((sum, p) => sum + (p.quantity || 0), 0))
    setLowStockCount(all.filter((p) => p.is_low_stock).length)
    setSiteOptions([...new Set(all.map((p) => p.site).filter(Boolean))].sort())
  }

  const loadRankMap = async () => {
    const params = buildParams({ page_size: ALL_PAGE_SIZE, ordering: 'id' })
    const { data } = await api.get(`/products/?${params.toString()}`)
    const results = data.results || data
    const map = {}
    results.forEach((p, idx) => { map[p.id] = idx + 1 })
    setRankMap(map)
  }

  useEffect(() => { loadStats(); loadRankMap() }, [])
  useEffect(() => { setPage(1) }, [search, statusFilter, siteFilter, pageSize])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [search, statusFilter, siteFilter, page, sortDir, pageSize])

  // Slide-swap: after rows re-render in their new order, animate each one by the
  // distance it actually moved (captured just before the click), instead of
  // letting the new order silently snap into place.
  useLayoutEffect(() => {
    const rows = tbodyRef.current?.querySelectorAll('tr[data-row-key]')
    if (!rows || flipPositions.current.size === 0) return
    rows.forEach((row) => {
      const prev = flipPositions.current.get(row.dataset.rowKey)
      if (!prev) return
      const next = row.getBoundingClientRect()
      const dy = prev.top - next.top
      if (Math.abs(dy) > 1) {
        row.style.transition = 'none'
        row.style.transform = `translateY(${dy}px)`
        requestAnimationFrame(() => {
          row.style.transition = 'transform .38s cubic-bezier(.34, 1.56, .64, 1)'
          row.style.transform = 'translateY(0)'
        })
      }
    })
    flipPositions.current = new Map()
  }, [products])

  const captureRowPositionsAndToggleSort = () => {
    const rows = tbodyRef.current?.querySelectorAll('tr[data-row-key]')
    const map = new Map()
    rows?.forEach((row) => map.set(row.dataset.rowKey, row.getBoundingClientRect()))
    flipPositions.current = map
    setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
  }

  const statusFilterOptions = [
    { value: '', label: 'All Status' },
    { value: 'good', label: 'Good' },
    { value: 'low', label: 'Low' },
  ]
  const siteFilterOptions = useMemo(
    () => [{ value: '', label: 'All Sites' }, ...siteOptions.map((s) => ({ value: s, label: s }))],
    [siteOptions]
  )

  const clearFilters = () => { setSearch(''); setStatusFilter(''); setSiteFilter('') }

  const openCreate = () => {
    setEditing(null)
    setForm(emptyForm)
    setSelectedProduct(null)
    setProductQuery('')
    setProductResults([])
    setSaveError('')
    setModalOpen(true)
  }

  const openEdit = (p) => {
    setEditing(p)
    setSelectedProduct(p)
    setForm({ site: p.site || '', location: p.location || '', quantity: p.quantity })
    setSaveError('')
    setModalOpen(true)
  }

  const searchProducts = async (q) => {
    if (!q) { setProductResults([]); return }
    const { data } = await api.get(`/products/?search=${encodeURIComponent(q)}&page_size=8`)
    setProductResults(data.results || data)
  }

  const pickProduct = (p) => {
    setSelectedProduct(p)
    setProductQuery(`${p.name} (${p.sku})`)
    setProductDropdownOpen(false)
    setForm((f) => ({ ...f, site: p.site || f.site, location: p.location || f.location, quantity: p.quantity }))
  }

  const handleScan = async (code) => {
    if (scanTarget === 'search') {
      setSearch(code)
      return { ok: true, message: `Searching for ${code}` }
    }
    const p = await findProductByBarcode(code)
    if (!p) return { ok: false, message: `No product with barcode ${code}` }
    pickProduct(p)
    return { ok: true, message: p.name }
  }

  // A hand scanner types the code then presses Enter: pick that product instead of submitting the form.
  const onComboKeyDown = async (e) => {
    if (e.key !== 'Enter') return
    e.preventDefault()
    const q = productQuery.trim()
    if (!q) return
    const p = productResults.find((r) => String(r.sku).toLowerCase() === q.toLowerCase())
      || (await findProductByBarcode(q))
      || (productResults.length === 1 ? productResults[0] : null)
    if (p) pickProduct(p)
  }

  useEffect(() => {
    const t = setTimeout(() => { if (!editing) searchProducts(productQuery) }, 250)
    return () => clearTimeout(t)
  }, [productQuery])

  useEffect(() => {
    function onClickOutside(e) {
      if (productSearchRef.current && !productSearchRef.current.closest('.product-combo')?.contains(e.target)) {
        setProductDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const refreshAll = () => { load(); loadStats(); loadRankMap() }

  const save = async (e) => {
    e.preventDefault()
    setSaveError('')
    const targetId = editing ? editing.id : selectedProduct?.id
    if (!targetId) {
      setSaveError('Please search for and select a product first.')
      return
    }
    try {
      await api.patch(`/products/${targetId}/`, {
        site: form.site, location: form.location, quantity: form.quantity,
      })
      setModalOpen(false)
      refreshAll()
    } catch (err) {
      const data = err.response?.data
      const firstError = data && typeof data === 'object' ? Object.values(data)[0] : null
      setSaveError((Array.isArray(firstError) ? firstError[0] : firstError) || 'Could not save this record. Please check the fields and try again.')
    }
  }

  const exportXlsx = async () => {
    setExportOpen(false)
    const params = buildParams({ page_size: ALL_PAGE_SIZE, ordering: sortDir === 'asc' ? 'id' : '-id' })
    const { data } = await api.get(`/products/?${params.toString()}`)
    const list = data.results || data
    await exportExcel({
      fileName: 'inventory', sheetName: 'Inventory', title: 'Inventory Report',
      exportedBy: (() => { try { return JSON.parse(localStorage.getItem('user') || '{}').username || '' } catch { return '' } })(),
      columns: [
        { header: 'No', key: 'no', width: 7, align: 'center' },
        { header: 'Product', key: 'name', width: 38 },
        { header: 'Barcode', key: 'sku', width: 18, mono: true },
        { header: 'Status', key: 'status', width: 12, align: 'center', badge: BADGES.stock },
        { header: 'Site', key: 'site', width: 16 },
        { header: 'Location', key: 'location', width: 18 },
        { header: 'Quantity', key: 'qty', width: 12, align: 'right', format: '#,##0' },
        { header: 'Created', key: 'created', width: 16, align: 'center' },
      ],
      rows: list.map((p, i) => ({ no: i + 1, name: p.name, sku: p.sku, status: p.is_low_stock ? 'Low' : 'Good', site: p.site || '', location: p.location || '', qty: Number(p.quantity) || 0, created: formatDate(p.created_at) })),
      totals: [{ key: 'qty' }],
    })
  }

  const exportCsv = async () => {
    setExportOpen(false)
    const params = buildParams({ page_size: ALL_PAGE_SIZE, ordering: sortDir === 'asc' ? 'id' : '-id' })
    const { data } = await api.get(`/products/?${params.toString()}`)
    const rows = data.results || data
    const header = ['No', 'Product', 'Barcode', 'Status', 'Site', 'Location', 'Quantity', 'Created']
    const csvRows = rows.map((p, idx) => [
      idx + 1, p.name, p.sku, p.is_low_stock ? 'Low' : 'Good', p.site || '', p.location || '', p.quantity, formatDate(p.created_at),
    ])
    const csv = [header, ...csvRows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'inventory.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  usePageHeader({
    title: 'Inventory',
    subtitle: 'Track and manage stock across all sites and locations.',
    actions: (
      <>
        <div className="export-wrap" ref={exportBtnRef}>
          <button className="export-btn" onClick={() => setExportOpen((o) => !o)}>
            <Download size={15} /> Export <ChevronDown size={13} />
          </button>
          {exportOpen && (
            <div className="export-menu">
              <div className="export-option" onClick={exportXlsx}>Export as Excel (.xlsx)</div>
              <div className="export-option" onClick={exportCsv}>Export as CSV</div>
            </div>
          )}
        </div>
        <button className="add-btn" onClick={openCreate}><Plus size={16} /> Add</button>
      </>
    ),
  }, [exportOpen])

  const effectivePageSize = pageSize === 'all' ? ALL_PAGE_SIZE : pageSize
  const pageCount = Math.max(1, Math.ceil(productCount / effectivePageSize))
  const rangeStart = productCount === 0 ? 0 : (page - 1) * effectivePageSize + 1
  const rangeEnd = Math.min(page * effectivePageSize, productCount)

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

.add-btn { display: inline-flex; align-items: center; gap: 6px; padding: 10px 22px; border-radius: 10px; font-size: 13.5px; font-weight: 700; cursor: pointer; border: none; background: var(--orange); color: #fff; transition: background .15s, transform .15s cubic-bezier(.34, 1.56, .64, 1); }
.add-btn:active { transform: scale(.95); }
.add-btn:hover { background: #d95f16; transform: translateY(-1px); }

.export-wrap { position: relative; }
.export-btn { display: inline-flex; align-items: center; gap: 6px; padding: 10px 16px; border-radius: 10px; font-size: 13.5px; font-weight: 600; cursor: pointer; border: 1px solid var(--border); background: #fff; color: var(--navy); }
.export-btn:hover { border-color: #d8dbe6; }
.export-menu { position: absolute; top: calc(100% + 6px); right: 0; background: #fff; border: 1px solid var(--border); border-radius: 10px; box-shadow: 0 14px 32px rgba(30,34,60,.16); z-index: 40; padding: 6px; min-width: 160px; animation: ddOpen .14s ease-out; }
.export-option { padding: 9px 12px; border-radius: 8px; font-size: 13px; color: #333850; cursor: pointer; }
.export-option:hover { background: var(--orange-light); color: var(--orange); }

@keyframes cardIn { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
.stats-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-bottom: 18px; }
.stat-card { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px; display: flex; align-items: center; justify-content: space-between; transition: box-shadow .2s ease, transform .2s cubic-bezier(.34, 1.56, .64, 1); animation: cardIn .35s ease-out backwards; }
.stats-row .stat-card:nth-child(1) { animation-delay: .03s; }
.stats-row .stat-card:nth-child(2) { animation-delay: .08s; }
.stats-row .stat-card:nth-child(3) { animation-delay: .13s; }
.stat-card:hover { box-shadow: 0 10px 24px rgba(30,34,60,.08); transform: translateY(-3px); }
.stat-card:hover .stat-icon { transform: scale(1.08) rotate(-4deg); }
.stat-label { color: #8a8fa3; font-size: 13.5px; margin-bottom: 8px; }
.stat-value { font-size: 26px; font-weight: 800; color: var(--navy); }
.stat-value.warn { color: var(--red); }
.stat-icon { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; color: var(--orange); transition: transform .2s cubic-bezier(.34, 1.56, .64, 1); }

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
.col-product { width: 20%; }
.col-barcode { width: 12%; }
.col-status { width: 11%; }
.col-site { width: 11%; }
.col-location { width: 11%; }
.col-qty { width: 9%; }
.col-created { width: 12%; }
.col-actions { width: 90px; }

.data-table thead th { text-align: center; font-size: 11.5px; text-transform: uppercase; letter-spacing: .4px; color: #9aa0b4; padding: 10px 14px; border-bottom: 1px solid var(--border); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.data-table thead th.num { text-align: center; }
.data-table th.no-col { color: var(--orange); text-align: center; }
.data-table th.sortable { cursor: pointer; user-select: none; perspective: 400px; }
.data-table th.sortable:hover { color: var(--orange); }
.no-col-inner { display: flex; align-items: center; justify-content: center; gap: 4px; }
.sort-chevron { display: inline-block; transition: transform .35s cubic-bezier(.34, 1.56, .64, 1); }
.sort-chevron.asc { transform: rotateX(180deg); }

.data-table td { padding: 10px 14px; border-bottom: 1px solid var(--border); font-size: 13.5px; color: #14161f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center; }
.data-table td.no-col { text-align: center; }
.data-table td.num { text-align: center; }
.data-table td.barcode-cell { font-family: 'Courier New', monospace; font-size: 13px; font-weight: 700; }
.data-table td.name-cell { font-weight: 600; color: #0c0d13; white-space: normal; }
.data-table tbody tr.data-row { animation: rowFadeIn .25s ease-out; transition: background .1s; }
.data-table tbody tr.data-row:hover { background: #FAFAFD; }
.data-table tr:last-child td { border-bottom: none; }
@keyframes rowFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

.status-badge { display: inline-flex; align-items: center; gap: 5px; padding: 4px 11px; border-radius: 20px; font-size: 11.5px; font-weight: 700; }
.status-badge .dot { width: 6px; height: 6px; border-radius: 50%; }
.status-badge.good { background: #e8f8ee; color: #1e9e57; }
.status-badge.good .dot { background: #1e9e57; }
.status-badge.low { background: #FFF7E8; color: #C77700; }
.status-badge.low .dot { background: #C77700; }

.actions-col { text-align: center; overflow: visible; }
.row-actions { display: inline-flex; align-items: center; gap: 4px; background: var(--bg); border-radius: 10px; padding: 4px 5px; }
.row-actions button { border: none; background: transparent; border-radius: 7px; width: 26px; height: 26px; display: flex; align-items: center; justify-content: center; cursor: pointer; color: #8a8fa3; transition: background .15s, color .15s, transform .15s cubic-bezier(.34, 1.56, .64, 1); }
.row-actions button:hover svg { transform: scale(1.15); }
.row-actions button svg { transition: transform .15s cubic-bezier(.34, 1.56, .64, 1); }
.row-actions button:active { transform: scale(.88); }
.row-actions button:hover { background: #fff; box-shadow: 0 1px 4px rgba(30,34,60,.1); transform: translateY(-1px); }
.row-actions button.act-view:hover { color: #2f6fed; }
.row-actions button.act-edit:hover { color: var(--orange); }

.empty-state-block { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 56px 20px; color: #b5b9c9; }
.empty-state-block h4 { margin: 0; color: #6a6f87; font-size: 14.5px; }
.empty-state-block p { margin: 0; font-size: 13px; }
.empty-row { text-align: center; padding: 0 !important; }

.loading-overlay { position: absolute; inset: 0; background: rgba(255,255,255,.6); display: flex; align-items: center; justify-content: center; border-radius: 16px; z-index: 5; animation: overlayFade .15s ease-out; }
@keyframes overlayFade { from { opacity: 0; } to { opacity: 1; } }

@keyframes shimmer { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
.skeleton-bar { display: inline-block; height: 12px; width: 100%; border-radius: 6px; background: linear-gradient(90deg, #eef0f4 25%, #f7f8fb 37%, #eef0f4 63%); background-size: 400% 100%; animation: shimmer 1.4s ease infinite; }
.skeleton-row td { animation: rowFadeIn .2s ease-out; }

.pagination-bar { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px 6px; font-size: 12.5px; color: #9aa0b4; flex-wrap: wrap; gap: 10px; }
.pagination-left { display: flex; align-items: center; gap: 12px; }
.pagination-controls { display: flex; align-items: center; gap: 6px; }
.page-btn { border: 1px solid var(--border); background: #fff; width: 30px; height: 30px; border-radius: 8px; cursor: pointer; display: flex; align-items: center; justify-content: center; color: var(--navy); transition: background .12s, opacity .12s, transform .15s cubic-bezier(.34, 1.56, .64, 1); }
.page-btn:active:not(:disabled) { transform: scale(.88); }
.page-btn:hover:not(:disabled) { background: var(--orange-light); color: var(--orange); }
.page-btn:disabled { opacity: .4; cursor: not-allowed; }
.page-label { font-weight: 600; color: var(--navy); padding: 0 4px; }

/* Custom animated dropdown */
@keyframes ddOpen { from { opacity: 0; transform: translateY(-6px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
.dd { position: relative; width: 100%; }
.dd-trigger { width: 100%; display: flex; align-items: center; gap: 8px; padding: 11px 13px; border-radius: 12px; border: 1.5px solid var(--border); background: #FBFBFD; cursor: pointer; font-size: 13.5px; color: #1e2233; transition: border-color .15s, box-shadow .15s, background .15s; text-align: left; }
.dd-trigger:hover { border-color: #d8dbe6; }
.dd-trigger.open { border-color: var(--orange); background: #fff; box-shadow: 0 0 0 4px rgba(234,108,31,.12); }
.dd-trigger svg:first-child { color: #b5b9c9; flex-shrink: 0; }
.dd-value { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dd-value.placeholder { color: #c3c7d6; }
.dd-chevron { color: #9aa0b4; transition: transform .3s cubic-bezier(.34, 1.56, .64, 1); flex-shrink: 0; }
.dd-chevron.open { transform: rotate(180deg); }
.dd-panel { background: #fff; border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 14px 32px rgba(30,34,60,.16); z-index: 200; overflow-y: auto; padding: 6px; animation: ddOpen .14s ease-out; transform-origin: top; }
.dd-option { padding: 8px 12px; border-radius: 8px; font-size: 13px; color: #333850; cursor: pointer; transition: background .1s, color .1s; }
.dd-option:hover { background: var(--orange-light); color: var(--orange); }
.dd-option.active { background: var(--orange); color: #fff; }
.dd-compact { width: auto; min-width: 150px; }
.dd-compact .dd-trigger { padding: 8px 12px; border-radius: 10px; background: #FBFBFD; font-size: 13.5px; }

/* Modal */
.modal-backdrop { position: fixed; inset: 0; background: rgba(20,22,40,.5); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 50; }
.modal { background: #fff; border-radius: 16px; width: 520px; max-width: 92vw; max-height: 88vh; overflow-y: auto; }
.modal-header { display: flex; justify-content: space-between; align-items: center; padding: 18px 22px; border-bottom: 1px solid var(--border); }
.modal-header h3 { margin: 0; font-size: 17px; color: var(--navy); }
.modal-header button { border: none; background: none; cursor: pointer; color: #9aa0b4; }

@keyframes modalPop { from { opacity: 0; transform: scale(.97) translateY(6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
.modal-v2 { width: 460px; animation: modalPop .16s ease-out; }
.modal-v2-header { display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px 14px; }
.modal-icon { width: 36px; height: 36px; border-radius: 10px; background: var(--orange); color: #fff; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.modal-v2-heading { flex: 1; }
.modal-v2-heading h3 { margin: 0 0 1px; font-size: 15.5px; color: var(--navy); font-weight: 800; }
.modal-v2-heading p { margin: 0; font-size: 12px; color: #9aa0b4; }
.modal-close { border: none; background: none; cursor: pointer; color: #9aa0b4; margin-top: 2px; }
.modal-close:hover { color: var(--orange); }

.modal-body-v2 { padding: 2px 20px 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px 12px; max-height: 65vh; overflow-y: auto; overflow-x: visible; }
.field.full { grid-column: 1 / -1; }
.field { display: flex; flex-direction: column; gap: 5px; }
.field-label-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; color: #333850; }
.field-badge { font-size: 9.5px; font-weight: 700; padding: 2px 8px; border-radius: 20px; letter-spacing: .2px; }
.field-badge.required { background: var(--orange-light); color: var(--orange); }
.field-badge.optional { background: #EEF0F5; color: #9aa0b4; }

.save-error-alert { grid-column: 1 / -1; display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px; background: #FDECEC; border: 1px solid #F6C6C6; border-radius: 10px; color: #B3261E; font-size: 11.5px; }
.save-error-alert svg { flex-shrink: 0; margin-top: 1px; }

.field input { width: 100%; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--border); font-size: 13px; outline: none; background: #fff; color: #1e2233; transition: border-color .15s; }

.input-icon-wrap { position: relative; display: flex; align-items: center; }
.input-icon-wrap svg { position: absolute; left: 11px; color: #b5b9c9; pointer-events: none; z-index: 1; }
.input-icon-wrap input { padding-left: 32px; }
.input-icon-wrap .combo-scan-btn { position: absolute; right: 6px; width: 30px; height: 30px; border: none; border-radius: 8px; background: var(--orange); color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: transform .15s; }
.input-icon-wrap .combo-scan-btn svg { position: static; color: #fff; pointer-events: none; }
.input-icon-wrap .combo-scan-btn:hover { transform: scale(1.06); }
.product-combo .input-icon-wrap input { padding-right: 44px; }
.search-scan-btn { border: none; background: var(--orange); color: #fff; width: 28px; height: 28px; border-radius: 8px; display: flex; align-items: center; justify-content: center; cursor: pointer; flex-shrink: 0; margin: -3px -8px -3px 0; transition: transform .15s; }
.search-scan-btn:hover { transform: scale(1.06); }
.search-box .search-scan-btn svg { color: #fff; }

.product-combo { position: relative; }
.product-combo-panel {
  position: absolute; top: calc(100% + 4px); left: 0; right: 0; background: #fff; border: 1px solid var(--border);
  border-radius: 10px; box-shadow: 0 14px 32px rgba(30,34,60,.16); z-index: 60; max-height: 200px; overflow-y: auto;
  padding: 5px; animation: ddOpen .14s ease-out;
}
.product-combo-option { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 8px 10px; border-radius: 8px; cursor: pointer; }
.product-combo-option:hover { background: var(--orange-light); }
.product-combo-option .name-cell { font-size: 13px; color: #1e2233; font-weight: 600; }
.product-combo-option .barcode-cell { font-family: 'Courier New', monospace; font-size: 12px; color: #9aa0b4; }

.locked-product {
  display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 12px;
  border-radius: 9px; border: 1px solid var(--border); background: #F7F8FB;
}
.locked-product .name-cell { font-size: 13px; font-weight: 600; color: #1e2233; }
.locked-product .barcode-cell { font-family: 'Courier New', monospace; font-size: 12px; color: #9aa0b4; }
.field input::placeholder { color: #c3c7d6; }
.field input:focus { border-color: var(--orange); }

@keyframes slideDown { from { opacity: 0; max-height: 0; } to { opacity: 1; max-height: 60px; } }
.custom-reorder-input { margin-top: 6px; overflow: hidden; animation: slideDown .18s ease-out; }

.modal-actions-v2 { display: flex; gap: 10px; padding: 12px 20px 18px; border-top: 1px solid var(--border); margin-top: 2px; }
.cancel-btn-v2, .submit-btn-v2 { padding: 10px; border-radius: 10px; font-weight: 700; font-size: 13px; cursor: pointer; border: none; transition: background .15s, transform .15s cubic-bezier(.34, 1.56, .64, 1); }
.cancel-btn-v2:active, .submit-btn-v2:active { transform: scale(.96); }
.cancel-btn-v2 { flex: 1; background: #F0F1F5; color: #6a6f87; }
.cancel-btn-v2:hover { background: #E6E8EF; }
.submit-btn-v2 { flex: 2; background: var(--orange); color: #fff; }
.submit-btn-v2:hover { background: #d95f16; }

/* View modal */
.view-modal-v2 { width: 440px; animation: modalPop .16s ease-out; }
.view-modal-v2 .modal-v2-heading p { font-size: 12px; color: #9aa0b4; margin-top: 1px; }
.view-status-row { display: flex; align-items: center; gap: 10px; padding: 0 20px 14px; }
.view-modal-body { padding: 4px 20px 18px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px 16px; }
.view-row { display: flex; flex-direction: column; gap: 3px; }
.view-row span.label { display: flex; align-items: center; gap: 5px; font-size: 11px; color: #9aa0b4; text-transform: uppercase; letter-spacing: .3px; }
.view-row span.value { font-size: 14px; color: var(--navy); font-weight: 600; }

@media (max-width: 768px) {
  .stats-row { grid-template-columns: 1fr; gap: 12px; }
  .toolbar { flex-direction: column; align-items: stretch; }
  .dd-compact { width: 100%; min-width: 0; }
  .search-box { margin-left: 0; width: 100%; min-width: 0; }
  .search-box input { width: 100%; }
  .clear-filters-btn { align-self: flex-start; }
  .panel, .table-panel { padding: 14px; }
  .modal-v2, .view-modal-v2 { width: 94vw; }
  .modal-body-v2, .view-modal-body { grid-template-columns: 1fr; }

  .table-panel { overflow-x: visible; }
  .data-table, .data-table tbody, .data-table tr { display: block; width: 100%; }
  .data-table thead { display: none; }
  .data-table tr.data-row {
    border: 1px solid var(--border); border-radius: 12px; margin-bottom: 10px; padding: 4px 14px; background: #fff;
  }
  .data-table td {
    display: flex; align-items: center; justify-content: space-between; gap: 12px;
    padding: 9px 0; border-bottom: 1px solid var(--border); white-space: normal; text-align: right;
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
            <div className="stat-label">Total Products</div>
            <div className="stat-value">{totalCount}</div>
          </div>
          <div className="stat-icon"><Database size={26} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Total Quantity</div>
            <div className="stat-value">{totalQuantity.toLocaleString()}</div>
          </div>
          <div className="stat-icon"><Package size={26} /></div>
        </div>
        <div className="stat-card">
          <div>
            <div className="stat-label">Low Stock</div>
            <div className="stat-value warn">{lowStockCount}</div>
          </div>
          <div className="stat-icon"><AlertTriangle size={26} /></div>
        </div>
      </div>

      <div className="toolbar">
        <Dropdown compact icon={MapPin} value={siteFilter} onChange={setSiteFilter} options={siteFilterOptions} placeholder="Site" />
        <Dropdown compact icon={AlertTriangle} value={statusFilter} onChange={setStatusFilter} options={statusFilterOptions} placeholder="Status" />
        {hasFilters && (
          <button className="clear-filters-btn" onClick={clearFilters}><XCircle size={14} /> Clear</button>
        )}
        <div className="search-box">
          {loading && search ? <Loader2 size={16} className="spin-icon" /> : <Search size={16} />}
          <input placeholder="Search record…" value={search} onChange={(e) => setSearch(e.target.value)} />
          <button type="button" className="search-scan-btn" title="Scan barcode with camera" onClick={() => setScanTarget('search')}>
            <Camera size={15} />
          </button>
        </div>
      </div>

      <div className="panel table-panel">
        {loading && products.length > 0 && (
          <div className="loading-overlay"><Loader2 size={22} className="spin-icon" /></div>
        )}
        <table className="data-table">
          <colgroup>
            <col className="col-no" />
            <col className="col-product" />
            <col className="col-barcode" />
            <col className="col-status" />
            <col className="col-site" />
            <col className="col-location" />
            <col className="col-qty" />
            <col className="col-created" />
            <col className="col-actions" />
          </colgroup>
          <thead>
            <tr>
              <th className="no-col sortable" onClick={captureRowPositionsAndToggleSort}>
                <span className="no-col-inner">
                  № {hasFilters
                    ? (sortDir === 'asc' ? `${rangeStart}-${rangeEnd}` : `${rangeEnd}-${rangeStart}`)
                    : (sortDir === 'asc' ? `1-${totalCount}` : `${totalCount}-1`)}
                  <ChevronDown size={12} className={`sort-chevron ${sortDir === 'asc' ? 'asc' : ''}`} />
                </span>
              </th>
              <th>Product</th><th>Barcode</th><th>Status</th><th>Site</th><th>Location</th>
              <th className="num qty-cell">Quantity</th><th className="created-cell">Created</th><th>Actions</th>
            </tr>
          </thead>
          <tbody ref={tbodyRef}>
            {loading && products.length === 0 ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={`skeleton-${i}`} className="skeleton-row">
                  <td><span className="skeleton-bar" style={{ width: '20px' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '75%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '60%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '50px' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '55%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '50%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '30%', marginLeft: 'auto' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '65%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '60px' }} /></td>
                </tr>
              ))
            ) : (
              <>
                {products.map((p, idx) => (
                  <tr key={p.id} data-row-key={p.id} className="data-row">
                    <td className="no-col" data-label="No">
                      {hasFilters
                        ? (sortDir === 'asc' ? rangeStart + idx : rangeEnd - idx)
                        : (rankMap[p.id] ?? '—')}
                    </td>
                    <td className="name-cell" data-label="Product">{p.name}</td>
                    <td className="barcode-cell" data-label="Barcode">{p.sku}</td>
                    <td data-label="Status">
                      <span className={`status-badge ${p.is_low_stock ? 'low' : 'good'}`}>
                        <span className="dot" /> {p.is_low_stock ? 'Low' : 'Good'}
                      </span>
                    </td>
                    <td data-label="Site">{p.site || '—'}</td>
                    <td data-label="Location">{p.location || '—'}</td>
                    <td className="num qty-cell" data-label="Quantity">{p.quantity}</td>
                    <td className="created-cell" data-label="Created">{formatDate(p.created_at)}</td>
                    <td className="actions-col" data-label="Actions">
                      <div className="row-actions">
                        <button className="act-view" title="View" onClick={() => setViewing(p)}><Eye size={13} /></button>
                        <button className="act-edit" title="Edit" onClick={() => openEdit(p)}><Pencil size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && products.length === 0 && (
                  <tr><td colSpan={9} className="empty-row">
                    <div className="empty-state-block">
                      <Database size={30} />
                      <h4>No inventory records found</h4>
                      <p>{hasFilters ? 'Try adjusting your filters or search.' : 'Add your first item to get started.'}</p>
                    </div>
                  </td></tr>
                )}
              </>
            )}
          </tbody>
        </table>

        {productCount > 0 && (
          <div className="pagination-bar">
            <div className="pagination-left">
              <span>Showing {rangeStart}–{rangeEnd} of {productCount}</span>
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
          <div className="modal view-modal-v2" onClick={(e) => e.stopPropagation()}>
            <div className="modal-v2-header">
              <div className="modal-icon"><Database size={17} /></div>
              <div className="modal-v2-heading">
                <h3>{viewing.name}</h3>
                <p className="barcode-cell">{viewing.sku}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setViewing(null)}><X size={16} /></button>
            </div>
            <div className="view-status-row">
              <span className={`status-badge ${viewing.is_low_stock ? 'low' : 'good'}`}>
                <span className="dot" /> {viewing.is_low_stock ? 'Low' : 'Good'}
              </span>
              <span>{viewing.quantity} on hand</span>
            </div>
            <div className="view-modal-body">
              <div className="view-row"><span className="label"><MapPin size={11} /> Site</span><span className="value">{viewing.site || '—'}</span></div>
              <div className="view-row"><span className="label"><MapPin size={11} /> Location</span><span className="value">{viewing.location || '—'}</span></div>
              <div className="view-row"><span className="label"><Tag size={11} /> Category</span><span className="value">{viewing.category_name || '—'}</span></div>
              <div className="view-row"><span className="label"><Users size={11} /> Supplier</span><span className="value">{viewing.supplier_name || '—'}</span></div>
              <div className="view-row"><span className="label">Reorder Level</span><span className="value">{viewing.reorder_level}</span></div>
              <div className="view-row"><span className="label">Created</span><span className="value">{formatDate(viewing.created_at)}</span></div>
            </div>
            <div className="modal-actions-v2">
              <button className="cancel-btn-v2" onClick={() => setViewing(null)}>Close</button>
              <button className="submit-btn-v2" onClick={() => { const p = viewing; setViewing(null); openEdit(p) }}>
                <Pencil size={13} style={{ marginRight: 6, verticalAlign: -1 }} /> Edit
              </button>
            </div>
          </div>
        </div>
      )}

      {modalOpen && (
        <div className="modal-backdrop" onClick={() => setModalOpen(false)}>
          <form className="modal modal-v2" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div className="modal-v2-header">
              <div className="modal-icon"><Package size={17} /></div>
              <div className="modal-v2-heading">
                <h3>{editing ? 'Edit Record' : 'New Record'}</h3>
                <p>Fill in the inventory details below</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModalOpen(false)}><X size={16} /></button>
            </div>

            <div className="modal-body-v2">
              {saveError && (
                <div className="save-error-alert"><AlertTriangle size={16} /><div>{saveError}</div></div>
              )}

              <div className="field full">
                <FieldLabel required>Product</FieldLabel>
                {editing ? (
                  <div className="locked-product">
                    <span className="name-cell">{editing.name}</span>
                    <span className="barcode-cell">{editing.sku}</span>
                  </div>
                ) : (
                  <div className="product-combo">
                    <div className="input-icon-wrap">
                      <Search size={15} />
                      <input
                        ref={productSearchRef}
                        placeholder="Search/Scan by name or barcode…"
                        value={productQuery}
                        onFocus={() => setProductDropdownOpen(true)}
                        onChange={(e) => { setProductQuery(e.target.value); setSelectedProduct(null); setProductDropdownOpen(true) }}
                        onKeyDown={onComboKeyDown}
                      />
                      <button type="button" className="combo-scan-btn" title="Scan barcode with camera" onClick={() => setScanTarget('combo')}>
                        <Camera size={15} />
                      </button>
                    </div>
                    {productDropdownOpen && productResults.length > 0 && (
                      <div className="product-combo-panel">
                        {productResults.map((p) => (
                          <div key={p.id} className="product-combo-option" onClick={() => pickProduct(p)}>
                            <span className="name-cell">{p.name}</span>
                            <span className="barcode-cell">{p.sku}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="field">
                <FieldLabel required>Site</FieldLabel>
                <input required list="site-suggestions" placeholder="Select or type a site…" value={form.site} onChange={(e) => setForm({ ...form, site: e.target.value })} />
                <datalist id="site-suggestions">
                  {siteOptions.map((s) => <option key={s} value={s} />)}
                </datalist>
              </div>
              <div className="field">
                <FieldLabel>Location</FieldLabel>
                <input placeholder="A1-Shelf-5" value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
              </div>

              <div className="field full">
                <FieldLabel required>Quantity on Hand</FieldLabel>
                <input required type="number" min={0} placeholder="0" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
              </div>
            </div>

            <div className="modal-actions-v2">
              <button type="button" className="cancel-btn-v2" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="submit-btn-v2">{editing ? 'Save Changes' : 'Create Record'}</button>
            </div>
          </form>
        </div>
      )}
      <BarcodeScanner
        open={!!scanTarget}
        onClose={() => setScanTarget(null)}
        onScan={handleScan}
        title={scanTarget === 'search' ? 'Scan to search' : 'Scan a product'}
      />
      <ScrollToTop />
    </>
  )
}
