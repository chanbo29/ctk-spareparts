import React, { useEffect, useMemo, useRef, useState, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import {
  Plus, Search, Pencil, Trash2, Eye, X, Package, ImagePlus, Tag, Users, Zap, DollarSign, Download,
  ChevronDown, ChevronLeft, ChevronRight, XCircle, Loader2, AlertTriangle,
} from 'lucide-react'
import api from '../api/axios'
import { usePageHeader } from '../context/HeaderContext'
import { exportExcel, BADGES } from '../utils/exportExcel'
import ScrollToTop from '../components/ScrollToTop'

const empty = {
  sku: '', name: '', category: '', supplier: '', unit: 'pcs',
  cost_price: '', reorder_level: '',
}

const reorderOptions = [5, 10, 15, 20]
const pageSizeOptions = [
  { value: 20, label: '20 / page' },
  { value: 50, label: '50 / page' },
  { value: 100, label: '100 / page' },
  { value: 'all', label: 'Show All' },
]
const ALL_PAGE_SIZE = 5000

/** Custom select with a fade/slide-in animated panel, used for every dropdown on this page. */
function Dropdown({ icon: Icon, value, onChange, options, placeholder, compact }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const triggerRef = useRef(null)
  const panelRef = useRef(null)

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    const panelHeight = Math.min(options.length * 38 + 12, 176)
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

export default function Products() {
  const [products, setProducts] = useState([])
  const [productCount, setProductCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState('all')
  const [loading, setLoading] = useState(true)

  const [totalCount, setTotalCount] = useState(0)
  const [rankMap, setRankMap] = useState({})
  const [categories, setCategories] = useState([])
  const [suppliers, setSuppliers] = useState([])
  const [search, setSearch] = useState('')
  const [categoryFilter, setCategoryFilter] = useState('')
  const [supplierFilter, setSupplierFilter] = useState('')
  const [sortDir, setSortDir] = useState('desc')
  const tbodyRef = useRef(null)
  const flipPositions = useRef(new Map())

  const [modalOpen, setModalOpen] = useState(false)
  const [viewing, setViewing] = useState(null)
  const [confirmDelete, setConfirmDelete] = useState(null)
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(empty)
  const [reorderCustom, setReorderCustom] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [imageFile, setImageFile] = useState(null)
  const [imagePreview, setImagePreview] = useState(null)
  const fileInputRef = useRef(null)
  const [exportOpen, setExportOpen] = useState(false)
  const exportBtnRef = useRef(null)

  const hasFilters = !!(search || categoryFilter || supplierFilter)

  const exportXlsx = async () => {
    setExportOpen(false)
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (categoryFilter) params.set('category', categoryFilter)
    if (supplierFilter) params.set('supplier', supplierFilter)
    params.set('page_size', ALL_PAGE_SIZE)
    params.set('ordering', sortDir === 'asc' ? 'id' : '-id')
    const { data } = await api.get(`/products/?${params.toString()}`)
    const list = data.results || data
    await exportExcel({
      fileName: 'products', sheetName: 'Products', title: 'Product List',
      info: hasFilters ? ['Filtered view: ' + [search && `Search "${search}"`, categoryFilter && 'Category filter', supplierFilter && 'Supplier filter'].filter(Boolean).join(' · ')] : [],
      exportedBy: (() => { try { return JSON.parse(localStorage.getItem('user') || '{}').username || '' } catch { return '' } })(),
      columns: [
        { header: 'No', key: 'no', width: 7, align: 'center' },
        { header: 'Barcode', key: 'sku', width: 18, mono: true },
        { header: 'Name', key: 'name', width: 38 },
        { header: 'Category', key: 'category', width: 20 },
        { header: 'Reorder', key: 'reorder', width: 11, align: 'right', format: '#,##0' },
        { header: 'Supplier', key: 'supplier', width: 26 },
        { header: 'Date', key: 'date', width: 16, align: 'center' },
      ],
      rows: list.map((p, i) => ({ no: i + 1, sku: p.sku, name: p.name, category: p.category_name || '', reorder: Number(p.reorder_level) || 0, supplier: p.supplier_name || '', date: formatDate(p.created_at) })),
    })
  }

  const exportCsv = async () => {
    setExportOpen(false)
    const params = new URLSearchParams()
    if (search) params.set('search', search)
    if (categoryFilter) params.set('category', categoryFilter)
    if (supplierFilter) params.set('supplier', supplierFilter)
    params.set('page_size', ALL_PAGE_SIZE)
    params.set('ordering', sortDir === 'asc' ? 'id' : '-id')
    const { data } = await api.get(`/products/?${params.toString()}`)
    const rows = data.results || data
    const header = ['No', 'Barcode', 'Name', 'Category', 'Reorder', 'Supplier', 'Date']
    const csvRows = rows.map((p, idx) => [
      idx + 1, p.sku, p.name, p.category_name || '', p.reorder_level, p.supplier_name || '', formatDate(p.created_at),
    ])
    const csv = [header, ...csvRows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','))
      .join('\n')
    const blob = new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = 'products.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  const load = async () => {
    setLoading(true)
    try {
      const params = new URLSearchParams()
      if (search) params.set('search', search)
      if (categoryFilter) params.set('category', categoryFilter)
      if (supplierFilter) params.set('supplier', supplierFilter)
      if (page > 1) params.set('page', page)
      params.set('page_size', pageSize === 'all' ? ALL_PAGE_SIZE : pageSize)
      params.set('ordering', sortDir === 'asc' ? 'id' : '-id')
      const qs = params.toString()
      const { data } = await api.get(`/products/${qs ? `?${qs}` : ''}`)
      const results = data.results || data
      setProducts(results)
      setProductCount(data.count ?? results.length)
    } finally {
      setLoading(false)
    }
  }

  const loadTotalCount = async () => {
    const { data } = await api.get('/products/')
    setTotalCount(data.count ?? (data.results || data).length)
  }

  const loadRankMap = async () => {
    const params = new URLSearchParams()
    params.set('page_size', ALL_PAGE_SIZE)
    params.set('ordering', 'id')
    const { data } = await api.get(`/products/?${params.toString()}`)
    const results = data.results || data
    const map = {}
    results.forEach((p, idx) => { map[p.id] = idx + 1 })
    setRankMap(map)
  }

  const loadLookups = async () => {
    const [c, s] = await Promise.all([api.get('/categories/'), api.get('/suppliers/')])
    setCategories(c.data.results || c.data)
    setSuppliers(s.data.results || s.data)
  }

  useEffect(() => { loadLookups(); loadTotalCount(); loadRankMap() }, [])
  useEffect(() => { setPage(1) }, [search, categoryFilter, supplierFilter, pageSize])
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t) }, [search, categoryFilter, supplierFilter, page, sortDir, pageSize])

  // Slide-swap: after the rows re-render in their new order, work out how far each
  // one actually moved (captured just before the click) and animate that distance,
  // instead of letting them silently snap to their new position.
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

  const topCategories = useMemo(() => {
    return [...categories]
      .sort((a, b) => (b.product_count || 0) - (a.product_count || 0))
      .slice(0, 2)
  }, [categories])

  const categoryOptions = useMemo(() => categories.map((c) => ({ value: c.id, label: c.name })), [categories])
  const supplierOptions = useMemo(() => suppliers.map((s) => ({ value: s.id, label: s.name })), [suppliers])
  const categoryFilterOptions = useMemo(() => [{ value: '', label: 'All Categories' }, ...categoryOptions], [categoryOptions])
  const supplierFilterOptions = useMemo(() => [{ value: '', label: 'All Suppliers' }, ...supplierOptions], [supplierOptions])
  const reorderDropdownOptions = useMemo(
    () => [...reorderOptions.map((n) => ({ value: n, label: String(n) })), { value: 'custom', label: 'Custom…' }],
    []
  )

  const clearFilters = () => { setSearch(''); setCategoryFilter(''); setSupplierFilter('') }

  const resetImage = () => { setImageFile(null); setImagePreview(null) }

  const openCreate = () => {
    setEditing(null)
    setForm(empty)
    setReorderCustom(false)
    setSaveError('')
    resetImage()
    setModalOpen(true)
  }
  const openEdit = (p) => {
    setEditing(p)
    setForm({
      sku: p.sku, name: p.name, category: p.category || '', supplier: p.supplier || '',
      unit: p.unit, cost_price: p.cost_price, reorder_level: p.reorder_level,
    })
    setReorderCustom(!reorderOptions.includes(Number(p.reorder_level)))
    setSaveError('')
    resetImage()
    setModalOpen(true)
  }

  const onReorderChange = (val) => {
    if (val === 'custom') {
      setReorderCustom(true)
      setForm((f) => ({ ...f, reorder_level: '' }))
    } else {
      setReorderCustom(false)
      setForm((f) => ({ ...f, reorder_level: val }))
    }
  }
  const onPickImage = (e) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImageFile(file)
    setImagePreview(URL.createObjectURL(file))
  }

  const save = async (e) => {
    e.preventDefault()
    setSaveError('')
    let payload = form
    if (imageFile) {
      const fd = new FormData()
      Object.entries(form).forEach(([k, v]) => fd.append(k, v))
      fd.append('image', imageFile)
      payload = fd
    }
    try {
      if (editing) {
        await api.patch(`/products/${editing.id}/`, payload)
      } else {
        await api.post('/products/', payload)
      }
      setModalOpen(false)
      load()
      loadTotalCount()
      loadLookups()
      loadRankMap()
    } catch (err) {
      const data = err.response?.data
      const firstError = data && typeof data === 'object' ? Object.values(data)[0] : null
      setSaveError((Array.isArray(firstError) ? firstError[0] : firstError) || 'Could not save this product. Please check the fields and try again.')
    }
  }

  const remove = async (p) => {
    await api.delete(`/products/${p.id}/`)
    load()
    loadTotalCount()
    loadLookups()
    loadRankMap()
  }

  const confirmAndDelete = async () => {
    if (!confirmDelete) return
    setDeleteError('')
    setDeleting(true)
    try {
      await remove(confirmDelete)
      setConfirmDelete(null)
    } catch (err) {
      setDeleteError(err.response?.data?.detail || 'Could not delete this product. Please try again.')
    } finally {
      setDeleting(false)
    }
  }

  usePageHeader({
    title: 'Product',
    subtitle: 'Overview of all listed products, stock categories, and suppliers.',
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

.add-btn { display: inline-flex; align-items: center; gap: 6px; padding: 10px 22px; border-radius: 10px; font-size: 13.5px; font-weight: 700; cursor: pointer; border: none; background: var(--orange); color: #fff; transition: background .15s, transform .1s; }
.add-btn:hover { background: #d95f16; transform: translateY(-1px); }

.export-wrap { position: relative; }
.export-btn { display: inline-flex; align-items: center; gap: 6px; padding: 10px 16px; border-radius: 10px; font-size: 13.5px; font-weight: 600; cursor: pointer; border: 1px solid var(--border); background: #fff; color: var(--navy); }
.export-btn:hover { border-color: #d8dbe6; }
.export-menu { position: absolute; top: calc(100% + 6px); right: 0; background: #fff; border: 1px solid var(--border); border-radius: 10px; box-shadow: 0 14px 32px rgba(30,34,60,.16); z-index: 40; padding: 6px; min-width: 160px; animation: ddOpen .14s ease-out; }
.export-option { padding: 9px 12px; border-radius: 8px; font-size: 13px; color: #333850; cursor: pointer; }
.export-option:hover { background: var(--orange-light); color: var(--orange); }

.stats-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-bottom: 18px; }
.stat-card {
  background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px;
  display: flex; align-items: center; justify-content: space-between; transition: box-shadow .15s, transform .15s;
}
.stat-card:hover { box-shadow: 0 10px 24px rgba(30,34,60,.06); transform: translateY(-2px); }
.stat-label { color: #8a8fa3; font-size: 13.5px; margin-bottom: 8px; }
.stat-value { font-size: 26px; font-weight: 800; color: var(--navy); }
.stat-icon { width: 32px; height: 32px; display: flex; align-items: center; justify-content: center; background: none; color: var(--orange); }
.stat-icon.solid { background: none; color: var(--orange); }

.toolbar {
  display: flex; align-items: center; gap: 10px; margin-bottom: 16px; flex-wrap: wrap;
  background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 10px 14px; position: relative; z-index: 10;
}
.search-box {
  display: flex; align-items: center; gap: 8px; padding: 8px 14px; border: 1px solid var(--border); border-radius: 10px;
  background: #FBFBFD; margin-left: auto; transition: border-color .15s; min-width: 200px;
}
.search-box:focus-within { border-color: var(--orange); background: #fff; }
.search-box svg { color: #9aa0b4; flex-shrink: 0; }
.search-box input { border: none; outline: none; font-size: 13.5px; width: 200px; background: transparent; }
.clear-filters-btn {
  display: inline-flex; align-items: center; gap: 6px; border: none; background: none; color: #9aa0b4;
  font-size: 12.5px; font-weight: 600; cursor: pointer; padding: 6px 4px; transition: color .15s;
}
.clear-filters-btn:hover { color: var(--orange); }

.panel { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px; flex: 1; min-width: 320px; }
.table-panel { padding: 8px 0 0; overflow-x: auto; position: relative; contain: layout paint; }
.data-table { width: 100%; border-collapse: collapse; table-layout: fixed; }
.col-no { width: 70px; }
.col-barcode { width: 12%; }
.col-name { width: 22%; }
.col-category { width: 12%; }
.col-reorder { width: 9%; }
.col-supplier { width: 10%; }
.col-date { width: 11%; }
.col-actions { width: 100px; }
.data-table thead th { text-align: center; font-size: 11.5px; text-transform: uppercase; letter-spacing: .4px; color: #9aa0b4; padding: 10px 14px; border-bottom: 1px solid var(--border); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.data-table thead th.num { text-align: center; }
.data-table th.no-col { color: var(--orange); text-align: center; }
.data-table td.no-col { text-align: center; }
.data-table th.sortable { cursor: pointer; user-select: none; perspective: 400px; }
.data-table th.sortable:hover { color: var(--orange); }
.no-col-inner { display: flex; align-items: center; justify-content: center; gap: 4px; }
.sort-chevron { display: inline-block; transition: transform .35s cubic-bezier(.34, 1.56, .64, 1); }
.sort-chevron.asc { transform: rotateX(180deg); }
.data-table td.num { text-align: center; }
.data-table td { padding: 10px 14px; border-bottom: 1px solid var(--border); font-size: 13.5px; color: #14161f; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-align: center; }
.data-table td.barcode-cell { padding: 10px 18px 10px 16px; font-size: 13px; letter-spacing: .3px; color: #14161f; font-weight: 700; }
.data-table td.name-cell { padding: 10px 20px 10px 16px; font-weight: 600; color: #0c0d13; white-space: normal; }
.data-table tbody tr { transition: background .12s; }
.data-table tbody tr:nth-child(even) { background: #FAFBFD; }
.data-table tbody tr:hover { background: #F3F5FA; }
.data-table tr:last-child td { border-bottom: none; }
.mono { font-family: 'Courier New', monospace; font-size: 12.5px; font-weight: 700; }
.empty-row { text-align: center; padding: 0 !important; }
.data-table td.actions-col { text-align: center; overflow: visible; }
.row-actions {
  display: inline-flex; align-items: center; gap: 4px; background: var(--bg); border-radius: 10px; padding: 4px 5px;
}
.row-actions button {
  border: none; background: transparent; border-radius: 7px; width: 26px; height: 26px;
  display: flex; align-items: center; justify-content: center; cursor: pointer; color: #8a8fa3;
  transition: background .15s, color .15s, transform .1s;
}
.row-actions button:hover { background: #fff; box-shadow: 0 1px 4px rgba(30,34,60,.1); transform: translateY(-1px); }
.row-actions button.act-view:hover { color: #2f6fed; }
.row-actions button.act-edit:hover { color: var(--orange); }
.row-actions button.act-delete:hover { color: var(--red); }
.category-chip { padding: 5px 14px; border-radius: 20px; font-size: 13px; font-weight: 700; background: var(--orange-light); color: var(--orange); white-space: nowrap; }

.empty-state-block { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; padding: 56px 20px; color: #b5b9c9; }
.empty-state-block h4 { margin: 0; color: #6a6f87; font-size: 14.5px; }
.empty-state-block p { margin: 0; font-size: 13px; }

.loading-overlay {
  position: absolute; inset: 0; background: rgba(255,255,255,.6); display: flex; align-items: center; justify-content: center;
  border-radius: 16px; z-index: 5; animation: overlayFade .15s ease-out;
}
@keyframes overlayFade { from { opacity: 0; } to { opacity: 1; } }
.spin-icon { animation: spin 0.8s linear infinite; color: var(--orange); }
@keyframes spin { to { transform: rotate(360deg); } }

@keyframes rowFadeIn { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }
.data-table tbody tr.data-row { animation: rowFadeIn .25s ease-out; }

@keyframes shimmer { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }
.skeleton-bar {
  display: inline-block; height: 12px; width: 100%; border-radius: 6px;
  background: linear-gradient(90deg, #eef0f4 25%, #f7f8fb 37%, #eef0f4 63%);
  background-size: 400% 100%; animation: shimmer 1.4s ease infinite;
}
.skeleton-chip { height: 20px; border-radius: 20px; }
.skeleton-row td { animation: rowFadeIn .2s ease-out; }

.pagination-bar { display: flex; align-items: center; justify-content: space-between; padding: 14px 18px 6px; font-size: 12.5px; color: #9aa0b4; flex-wrap: wrap; gap: 10px; }
.pagination-left { display: flex; align-items: center; gap: 12px; }
.pagination-controls { display: flex; align-items: center; gap: 6px; }
.page-btn {
  border: 1px solid var(--border); background: #fff; width: 30px; height: 30px; border-radius: 8px; cursor: pointer;
  display: flex; align-items: center; justify-content: center; color: var(--navy); transition: background .12s, opacity .12s;
}
.page-btn:hover:not(:disabled) { background: var(--orange-light); color: var(--orange); }
.page-btn:disabled { opacity: .4; cursor: not-allowed; }
.page-label { font-weight: 600; color: var(--navy); padding: 0 4px; }

.modal-backdrop { position: fixed; inset: 0; background: rgba(20,22,40,.5); backdrop-filter: blur(6px); -webkit-backdrop-filter: blur(6px); display: flex; align-items: center; justify-content: center; z-index: 50; }
.modal { background: #fff; border-radius: 16px; width: 520px; max-width: 92vw; max-height: 88vh; overflow-y: auto; }
.modal-header { display: flex; justify-content: space-between; align-items: center; padding: 18px 22px; border-bottom: 1px solid var(--border); }
.modal-header h3 { margin: 0; font-size: 17px; color: var(--navy); }
.modal-header button { border: none; background: none; cursor: pointer; color: #9aa0b4; }

/* View (read-only) modal */
.view-modal-v3 { width: 480px; animation: modalPop .16s ease-out; }
.view-modal-v3 .modal-v2-heading p { font-size: 12px; color: #9aa0b4; margin-top: 1px; }
.badge { padding: 4px 11px; border-radius: 20px; font-size: 11px; font-weight: 700; }
.badge-ok { background: #e8f8ee; color: #1e9e57; }
.badge-warn { background: #FDECEC; color: var(--red); }

.view-hero-row { display: flex; gap: 14px; padding: 4px 20px 18px; }
.view-hero-image {
  flex: 0 0 92px; height: 92px; border-radius: 14px; overflow: hidden; background: var(--bg);
  display: flex; align-items: center; justify-content: center; border: 1.5px solid var(--border);
}
.view-hero-image img { width: 100%; height: 100%; object-fit: cover; }
.view-hero-image.placeholder { color: #c3c7d6; }

.view-stock-banner {
  flex: 1; border-radius: 14px; border: 1.5px solid var(--border); padding: 14px 16px;
  display: flex; flex-direction: column; justify-content: center; gap: 4px;
}
.view-stock-banner.good { background: #F4FCF8; border-color: #cdeedc; }
.view-stock-banner.low { background: #FFF8F0; border-color: #f6ddc0; }
.view-stock-number { font-size: 26px; font-weight: 800; line-height: 1; }
.view-stock-banner.good .view-stock-number { color: #1e9e57; }
.view-stock-banner.low .view-stock-number { color: var(--orange); }
.view-stock-unit { font-size: 12px; color: #6a6f87; margin-bottom: 4px; }
.view-stock-banner .badge { align-self: flex-start; }

.view-modal-body { padding: 4px 20px 18px; display: grid; grid-template-columns: 1fr 1fr; gap: 14px 16px; }
.view-row { display: flex; flex-direction: column; gap: 3px; }
.view-row span.label { display: flex; align-items: center; gap: 5px; font-size: 11px; color: #9aa0b4; text-transform: uppercase; letter-spacing: .3px; }
.view-row span.value { font-size: 14px; color: var(--navy); font-weight: 600; }
.view-row span.value.zero-value { color: #c3c7d6; }

/* Custom animated dropdown, used for Category/Supplier/Reorder Level (modal + toolbar) */
@keyframes ddOpen { from { opacity: 0; transform: translateY(-6px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
.dd { position: relative; width: 100%; }
.dd-trigger {
  width: 100%; display: flex; align-items: center; gap: 8px; padding: 11px 13px; border-radius: 12px;
  border: 1.5px solid var(--border); background: #FBFBFD; cursor: pointer; font-size: 13.5px; color: #1e2233;
  transition: border-color .15s, box-shadow .15s, background .15s; text-align: left;
}
.dd-trigger:hover { border-color: #d8dbe6; }
.dd-trigger.open { border-color: var(--orange); background: #fff; box-shadow: 0 0 0 4px rgba(234,108,31,.12); }
.dd-trigger svg:first-child { color: #b5b9c9; flex-shrink: 0; }
.dd-value { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dd-value.placeholder { color: #c3c7d6; }
.dd-chevron { color: #9aa0b4; transition: transform .18s ease; flex-shrink: 0; }
.dd-chevron.open { transform: rotate(180deg); }
.dd-panel {
  background: #fff; border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 14px 32px rgba(30,34,60,.16);
  z-index: 200; overflow-y: auto; padding: 6px; animation: ddOpen .14s ease-out; transform-origin: top;
}
.dd-option { padding: 8px 12px; border-radius: 8px; font-size: 13px; color: #333850; cursor: pointer; transition: background .1s, color .1s; }
.dd-option:hover { background: var(--orange-light); color: var(--orange); }
.dd-option.active { background: var(--orange); color: #fff; }

/* Compact variant used in the toolbar filter chips */
.dd-compact { width: auto; min-width: 150px; }
.dd-compact .dd-trigger { padding: 8px 12px; border-radius: 10px; background: #FBFBFD; font-size: 13.5px; }

/* Modal v2 — used by the Product add/edit dialog */
@keyframes modalPop { from { opacity: 0; transform: scale(.97) translateY(6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
.modal-v2 { width: 460px; animation: modalPop .16s ease-out; }
.modal-v2-header { display: flex; align-items: flex-start; gap: 12px; padding: 18px 20px 14px; }
.modal-icon {
  width: 36px; height: 36px; border-radius: 10px; background: var(--orange); color: #fff;
  display: flex; align-items: center; justify-content: center; flex-shrink: 0;
}
.modal-v2-heading { flex: 1; }
.modal-v2-heading h3 { margin: 0 0 1px; font-size: 15.5px; color: var(--navy); font-weight: 800; }
.modal-v2-heading p { margin: 0; font-size: 12px; color: #9aa0b4; }
.modal-close { border: none; background: none; cursor: pointer; color: #9aa0b4; margin-top: 2px; }
.modal-close:hover { color: var(--orange); }

.modal-body-v2 {
  padding: 2px 20px 16px; display: grid; grid-template-columns: 1fr 1fr; gap: 12px 12px;
  max-height: 65vh; overflow-y: auto; overflow-x: visible;
}
.field.full { grid-column: 1 / -1; }
.field { display: flex; flex-direction: column; gap: 5px; }
.field-label-row { display: flex; align-items: center; justify-content: space-between; font-size: 12px; font-weight: 600; color: #333850; }
.field-badge { font-size: 9.5px; font-weight: 700; padding: 2px 8px; border-radius: 20px; letter-spacing: .2px; }
.field-badge.required { background: var(--orange-light); color: var(--orange); }
.field-badge.optional { background: #EEF0F5; color: #9aa0b4; }

.save-error-alert {
  grid-column: 1 / -1; display: flex; align-items: flex-start; gap: 8px; padding: 10px 12px;
  background: #FDECEC; border: 1px solid #F6C6C6; border-radius: 10px; color: #B3261E; font-size: 11.5px;
}
.save-error-alert svg { flex-shrink: 0; margin-top: 1px; }

@keyframes confirmPop { from { opacity: 0; transform: scale(.94) translateY(6px); } to { opacity: 1; transform: scale(1) translateY(0); } }
.confirm-dialog {
  background: #fff; border-radius: 16px; width: 340px; max-width: 90vw; padding: 26px 24px 22px;
  text-align: center; animation: confirmPop .16s ease-out;
}
.confirm-icon {
  width: 44px; height: 44px; border-radius: 50%; background: #FDECEC; color: var(--red);
  display: flex; align-items: center; justify-content: center; margin: 0 auto 14px;
}
.confirm-dialog h3 { margin: 0 0 8px; font-size: 16px; color: var(--navy); }
.confirm-dialog p { margin: 0 0 20px; font-size: 13px; color: #6a6f87; line-height: 1.5; }
.confirm-dialog p strong { color: #1e2233; }
.confirm-error { background: #FDECEC; border: 1px solid #F6C6C6; color: #B3261E; font-size: 12px; padding: 10px 12px; border-radius: 9px; margin: -6px 0 16px; text-align: left; line-height: 1.4; }
.confirm-actions { display: flex; gap: 10px; }
.delete-btn-confirm {
  flex: 1; padding: 10px; border-radius: 10px; font-weight: 700; font-size: 13px; cursor: pointer;
  border: none; background: var(--red); color: #fff; transition: background .15s;
}
.delete-btn-confirm:hover { background: #c8382f; }
.delete-btn-confirm:disabled { opacity: .6; cursor: not-allowed; }

.field input {
  width: 100%; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--border); font-size: 13px;
  outline: none; background: #fff; color: #1e2233; transition: border-color .15s;
}
.field input::placeholder { color: #c3c7d6; }
.field input:focus { border-color: var(--orange); }

@keyframes slideDown { from { opacity: 0; max-height: 0; } to { opacity: 1; max-height: 60px; } }
.custom-reorder-input { margin-top: 6px; overflow: hidden; animation: slideDown .18s ease-out; }

.upload-box {
  border: 1.5px dashed #d8dbe6; border-radius: 12px; padding: 10px 12px;
  display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 8px;
  color: #b5b9c9; font-size: 12px; cursor: pointer; background: #FBFBFD; transition: border-color .15s, background .15s;
  position: relative;
}
.upload-box:hover { border-color: var(--orange); color: var(--orange); background: var(--orange-light); }
.upload-preview-wrap { position: relative; display: inline-flex; }
.upload-preview { max-height: 40px; border-radius: 8px; object-fit: contain; }
.upload-remove {
  position: absolute; top: -7px; right: -7px; width: 18px; height: 18px; border-radius: 50%;
  background: var(--navy); color: #fff; border: 2px solid #fff; display: flex; align-items: center; justify-content: center; cursor: pointer;
}

.modal-actions-v2 { display: flex; gap: 10px; padding: 12px 20px 18px; border-top: 1px solid var(--border); margin-top: 2px; }
.cancel-btn-v2, .submit-btn-v2 {
  padding: 10px; border-radius: 10px; font-weight: 700; font-size: 13px; cursor: pointer; border: none; transition: background .15s;
}
.cancel-btn-v2 { flex: 1; background: #F0F1F5; color: #6a6f87; }
.cancel-btn-v2:hover { background: #E6E8EF; }
.submit-btn-v2 { flex: 2; background: var(--orange); color: #fff; }
.submit-btn-v2:hover { background: #d95f16; }

@media (max-width: 768px) {
  .stats-row { grid-template-columns: 1fr; gap: 12px; }
  .toolbar { flex-direction: column; align-items: stretch; }
  .dd-compact { width: 100%; min-width: 0; }
  .search-box { margin-left: 0; width: 100%; min-width: 0; }
  .search-box input { width: 100%; }
  .clear-filters-btn { align-self: flex-start; }
  .panel, .table-panel { padding: 14px; }
  .modal-v2, .view-modal-v3 { width: 94vw; }
  .modal-body-v2 { grid-template-columns: 1fr; }
  .view-hero-row { flex-direction: column; }
  .view-modal-body { grid-template-columns: 1fr; }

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
  .data-table td.no-col { justify-content: space-between; }
  .data-table td.actions-col { justify-content: flex-end; }
  .data-table td.actions-col::before { display: none; }
  .data-table td.name-cell { text-align: right; }
}
      `}</style>

      <div className="stats-row">
        {topCategories.map((c) => (
          <div className="stat-card" key={c.id}>
            <div>
              <div className="stat-label">{c.name}</div>
              <div className="stat-value">{c.product_count ?? 0}</div>
            </div>
            <div className="stat-icon"><Package size={28} /></div>
          </div>
        ))}
        <div className="stat-card">
          <div>
            <div className="stat-label">Total Products</div>
            <div className="stat-value">{totalCount}</div>
          </div>
          <div className="stat-icon solid"><Zap size={28} /></div>
        </div>
      </div>

      <div className="toolbar">
        <Dropdown compact icon={Tag} value={categoryFilter} onChange={setCategoryFilter} options={categoryFilterOptions} placeholder="Category" />
        <Dropdown compact icon={Users} value={supplierFilter} onChange={setSupplierFilter} options={supplierFilterOptions} placeholder="Supplier" />
        {hasFilters && (
          <button className="clear-filters-btn" onClick={clearFilters}>
            <XCircle size={14} /> Clear
          </button>
        )}
        <div className="search-box">
          {loading && search ? <Loader2 size={16} className="spin-icon" /> : <Search size={16} />}
          <input placeholder="Search product…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <div className="panel table-panel">
        {loading && products.length > 0 && (
          <div className="loading-overlay"><Loader2 size={22} className="spin-icon" /></div>
        )}
        <table className="data-table">
          <colgroup>
            <col className="col-no" />
            <col className="col-barcode" />
            <col className="col-name" />
            <col className="col-category" />
            <col className="col-reorder" />
            <col className="col-supplier" />
            <col className="col-date" />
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
              <th>Barcode</th><th>Name</th><th>Category</th>
              <th className="num reorder-cell">Reorder</th><th className="supplier-cell">Supplier</th><th>Date</th><th>Actions</th>
            </tr>
          </thead>
          <tbody ref={tbodyRef}>
            {loading && products.length === 0 ? (
              Array.from({ length: 8 }).map((_, i) => (
                <tr key={`skeleton-${i}`} className="skeleton-row">
                  <td><span className="skeleton-bar" style={{ width: '20px' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '60%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '75%' }} /></td>
                  <td><span className="skeleton-bar skeleton-chip" style={{ width: '70px' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '30%', marginLeft: 'auto' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '50%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '65%' }} /></td>
                  <td><span className="skeleton-bar" style={{ width: '80px' }} /></td>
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
                    <td className="mono barcode-cell" data-label="Barcode">{p.sku}</td>
                    <td className="name-cell" data-label="Name">{p.name}</td>
                    <td data-label="Category"><span className="category-chip">{p.category_name || '—'}</span></td>
                    <td className="num reorder-cell" data-label="Reorder">{p.reorder_level}</td>
                    <td className="supplier-cell" data-label="Supplier">{p.supplier_name || '—'}</td>
                    <td data-label="Date">{formatDate(p.created_at)}</td>
                    <td className="actions-col" data-label="Actions">
                      <div className="row-actions">
                        <button className="act-view" title="View" onClick={() => setViewing(p)}><Eye size={13} /></button>
                        <button className="act-edit" title="Edit" onClick={() => openEdit(p)}><Pencil size={13} /></button>
                        <button className="act-delete" title="Delete" onClick={() => { setDeleteError(''); setConfirmDelete(p) }}><Trash2 size={13} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && products.length === 0 && (
                  <tr><td colSpan={8} className="empty-row">
                    <div className="empty-state-block">
                      <Package size={30} />
                      <h4>No products found</h4>
                      <p>{hasFilters ? 'Try adjusting your filters or search.' : 'Add your first product to get started.'}</p>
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
          <div className="modal view-modal-v3" onClick={(e) => e.stopPropagation()}>
            <div className="modal-v2-header">
              <div className="modal-icon"><Package size={17} /></div>
              <div className="modal-v2-heading">
                <h3>{viewing.name}</h3>
                <p className="mono">{viewing.sku}</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setViewing(null)}><X size={16} /></button>
            </div>

            <div className="view-hero-row">
              {viewing.image ? (
                <div className="view-hero-image"><img src={viewing.image} alt={viewing.name} /></div>
              ) : (
                <div className="view-hero-image placeholder"><Package size={26} /></div>
              )}
              <div className={`view-stock-banner ${viewing.is_low_stock ? 'low' : 'good'}`}>
                <div className="view-stock-number">{viewing.quantity}</div>
                <div className="view-stock-unit">{viewing.unit || 'units'} on hand</div>
                <span className={`badge ${viewing.is_low_stock ? 'badge-warn' : 'badge-ok'}`}>
                  {viewing.is_low_stock ? 'Low Stock' : 'In Stock'}
                </span>
              </div>
            </div>

            <div className="view-modal-body">
              <div className="view-row"><span className="label"><Tag size={11} /> Category</span><span className="value">{viewing.category_name || '—'}</span></div>
              <div className="view-row"><span className="label"><Users size={11} /> Supplier</span><span className="value">{viewing.supplier_name || '—'}</span></div>
              <div className="view-row"><span className="label"><DollarSign size={11} /> Cost / Unit</span><span className={`value ${Number(viewing.cost_price) === 0 ? 'zero-value' : ''}`}>${Number(viewing.cost_price).toFixed(2)}</span></div>
              <div className="view-row"><span className="label"><DollarSign size={11} /> Sale Price</span><span className={`value ${Number(viewing.sale_price) === 0 ? 'zero-value' : ''}`}>${Number(viewing.sale_price).toFixed(2)}</span></div>
              <div className="view-row"><span className="label">Reorder Level</span><span className="value">{viewing.reorder_level}</span></div>
              <div className="view-row"><span className="label">Date Added</span><span className="value">{formatDate(viewing.created_at)}</span></div>
            </div>

            <div className="modal-actions-v2">
              <button className="cancel-btn-v2" onClick={() => setViewing(null)}>Close</button>
              <button className="submit-btn-v2" onClick={() => { const p = viewing; setViewing(null); openEdit(p) }}>
                <Pencil size={13} style={{ marginRight: 6, verticalAlign: -1 }} /> Edit Product
              </button>
            </div>
          </div>
        </div>
      )}

      {confirmDelete && (
        <div className="modal-backdrop" onClick={() => setConfirmDelete(null)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-icon"><Trash2 size={20} /></div>
            <h3>Delete this product?</h3>
            <p><strong>{confirmDelete.name}</strong> ({confirmDelete.sku}) will be permanently removed. This can't be undone.</p>
            {deleteError && <div className="confirm-error">{deleteError}</div>}
            <div className="confirm-actions">
              <button className="cancel-btn-v2" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button className="delete-btn-confirm" onClick={confirmAndDelete} disabled={deleting}>{deleting ? 'Deleting…' : 'Delete'}</button>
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
                <h3>{editing ? 'Edit Product' : 'New Product'}</h3>
                <p>Fill in the product details below</p>
              </div>
              <button type="button" className="modal-close" onClick={() => setModalOpen(false)}><X size={16} /></button>
            </div>

            <div className="modal-body-v2">
              {saveError && (
                <div className="save-error-alert">
                  <AlertTriangle size={16} />
                  <div>{saveError}</div>
                </div>
              )}

              <div className="field full">
                <FieldLabel>Picture</FieldLabel>
                <label className="upload-box" onClick={() => fileInputRef.current?.click()}>
                  {imagePreview ? (
                    <div className="upload-preview-wrap">
                      <img src={imagePreview} alt="Preview" className="upload-preview" />
                      <span className="upload-remove" onClick={(e) => { e.stopPropagation(); resetImage() }}><X size={13} /></span>
                    </div>
                  ) : (
                    <>
                      <ImagePlus size={16} />
                      <span>Click to upload a picture</span>
                    </>
                  )}
                  <input ref={fileInputRef} type="file" accept="image/*" hidden onChange={onPickImage} />
                </label>
              </div>

              <div className="field">
                <FieldLabel required>Product Name</FieldLabel>
                <input required placeholder="Engine Oil Filter" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
              </div>
              <div className="field">
                <FieldLabel required>Barcode</FieldLabel>
                <input required placeholder="SN-ABC123" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} />
              </div>

              <div className="field">
                <FieldLabel required>Category</FieldLabel>
                <Dropdown value={form.category} onChange={(v) => setForm({ ...form, category: v })} options={categoryOptions} placeholder="Select…" />
              </div>
              <div className="field">
                <FieldLabel required>Reorder Level</FieldLabel>
                <Dropdown
                  value={reorderCustom ? 'custom' : form.reorder_level}
                  onChange={onReorderChange}
                  options={reorderDropdownOptions}
                  placeholder="Select…"
                />
                {reorderCustom && (
                  <div className="custom-reorder-input">
                    <input
                      required type="number" min={0} placeholder="Enter a number"
                      value={form.reorder_level}
                      onChange={(e) => setForm({ ...form, reorder_level: e.target.value })}
                    />
                  </div>
                )}
              </div>

              <div className="field">
                <FieldLabel required>Supplier</FieldLabel>
                <Dropdown value={form.supplier} onChange={(v) => setForm({ ...form, supplier: v })} options={supplierOptions} placeholder="Select…" />
              </div>
              <div className="field">
                <FieldLabel required>Cost / Unit ($)</FieldLabel>
                <input required type="number" step="0.01" min={0} placeholder="1" value={form.cost_price} onChange={(e) => setForm({ ...form, cost_price: e.target.value })} />
              </div>
            </div>

            <div className="modal-actions-v2">
              <button type="button" className="cancel-btn-v2" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="submit-btn-v2">{editing ? 'Save Changes' : 'Add Product'}</button>
            </div>
          </form>
        </div>
      )}
      <ScrollToTop />
    </>
  )
}
