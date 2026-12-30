import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import {
  Package, AlertTriangle, ArrowLeftRight, RefreshCw, Clock, ChevronDown,
  ArrowDownToLine, ArrowUpFromLine, TrendingUp,
} from 'lucide-react'
import { AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts'
import api from '../api/axios'
import { usePageHeader } from '../context/HeaderContext'

const periodOptions = [
  { value: 7, label: '7 Days' },
  { value: 14, label: '14 Days' },
  { value: 30, label: '30 Days' },
]

/** Custom select with a fade/slide-in animated panel, portal-rendered so it's never clipped. */
function Dropdown({ value, onChange, options }) {
  const [open, setOpen] = useState(false)
  const [pos, setPos] = useState(null)
  const triggerRef = useRef(null)
  const panelRef = useRef(null)

  useLayoutEffect(() => {
    if (!open || !triggerRef.current) return
    const rect = triggerRef.current.getBoundingClientRect()
    setPos({ left: rect.left, width: rect.width, top: rect.bottom + 6 })
  }, [open])

  useEffect(() => {
    function onClickOutside(e) {
      if (triggerRef.current?.contains(e.target)) return
      if (panelRef.current?.contains(e.target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onClickOutside)
    return () => document.removeEventListener('mousedown', onClickOutside)
  }, [])

  const selected = options.find((o) => o.value === value)

  return (
    <div className="dd">
      <button type="button" ref={triggerRef} className={`dd-trigger ${open ? 'open' : ''}`} onClick={() => setOpen((o) => !o)}>
        <span>{selected?.label}</span>
        <ChevronDown size={14} className={`dd-chevron ${open ? 'open' : ''}`} />
      </button>
      {open && pos && createPortal(
        <div ref={panelRef} className="dd-panel" style={{ position: 'fixed', top: pos.top, left: pos.left, width: pos.width }}>
          {options.map((o) => (
            <div key={o.value} className={`dd-option ${o.value === value ? 'active' : ''}`} onClick={() => { onChange(o.value); setOpen(false) }}>
              {o.label}
            </div>
          ))}
        </div>,
        document.body
      )}
    </div>
  )
}

function CustomTooltip({ active, payload, label }) {
  if (!active || !payload || payload.length === 0) return null
  return (
    <div className="chart-tooltip">
      <div className="chart-tooltip-date">{label}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="chart-tooltip-row">
          <span className="chart-tooltip-dot" style={{ background: p.color }} />
          <span className="chart-tooltip-label">{p.name}</span>
          <strong>{p.value}</strong>
        </div>
      ))}
    </div>
  )
}

export default function Dashboard() {
  const [days, setDays] = useState(7)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const navigate = useNavigate()

  const load = async () => {
    setLoading(true)
    try {
      const { data } = await api.get(`/dashboard/?days=${days}`)
      setData(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { load() }, [days])

  usePageHeader({
    title: 'Dashboard',
    subtitle: 'Overview of inventory, products, and transactions.',
    actions: (
      <>
        <Dropdown value={days} onChange={setDays} options={periodOptions} />
        <button className="sync-btn" onClick={load} disabled={loading}>
          <RefreshCw size={15} className={loading ? 'spin' : ''} /> Sync
        </button>
      </>
    ),
  }, [days, loading])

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

.sync-btn { display: inline-flex; align-items: center; gap: 6px; padding: 9px 16px; border-radius: 10px; font-size: 13.5px; font-weight: 600; cursor: pointer; border: 1px solid var(--border); background: #fff; color: var(--navy); transition: border-color .15s; }
.sync-btn:hover { border-color: #d8dbe6; }
.sync-btn:disabled { opacity: .7; cursor: not-allowed; }
.sync-btn .spin { animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

@keyframes ddOpen { from { opacity: 0; transform: translateY(-6px) scale(.98); } to { opacity: 1; transform: translateY(0) scale(1); } }
.dd { position: relative; }
.dd-trigger { display: flex; align-items: center; gap: 8px; padding: 9px 14px; border-radius: 10px; border: 1.5px solid var(--border); background: #fff; cursor: pointer; font-size: 13.5px; color: #1e2233; font-weight: 600; transition: border-color .15s, box-shadow .15s; }
.dd-trigger:hover { border-color: #d8dbe6; }
.dd-trigger.open { border-color: var(--orange); box-shadow: 0 0 0 4px rgba(234,108,31,.12); }
.dd-chevron { color: #9aa0b4; transition: transform .18s ease; }
.dd-chevron.open { transform: rotate(180deg); }
.dd-panel { background: #fff; border: 1px solid var(--border); border-radius: 12px; box-shadow: 0 14px 32px rgba(30,34,60,.16); z-index: 200; padding: 6px; animation: ddOpen .14s ease-out; }
.dd-option { padding: 8px 12px; border-radius: 8px; font-size: 13px; color: #333850; cursor: pointer; }
.dd-option:hover { background: var(--orange-light); color: var(--orange); }
.dd-option.active { background: var(--orange); color: #fff; }

.stats-row { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; margin-bottom: 20px; }
.stat-card {
  background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px;
  display: flex; align-items: center; justify-content: space-between; transition: box-shadow .15s, transform .15s;
}
.stat-card:hover { box-shadow: 0 10px 24px rgba(30,34,60,.06); transform: translateY(-2px); }
.stat-label { color: #8a8fa3; font-size: 13.5px; margin-bottom: 8px; }
.stat-value { font-size: 28px; font-weight: 800; color: var(--navy); }
.stat-icon { width: 46px; height: 46px; border-radius: 13px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.stat-icon.orange { background: var(--orange); color: #fff; box-shadow: 0 6px 16px rgba(234,108,31,.28); }
.stat-icon.orange-outline { background: var(--orange-light); color: var(--orange); }
.stat-icon.navy { background: var(--navy); color: #fff; box-shadow: 0 6px 16px rgba(43,52,103,.25); }

.panels-row { display: flex; gap: 18px; align-items: stretch; flex-wrap: wrap; }
.panel { background: #fff; border: 1px solid var(--border); border-radius: 16px; padding: 20px 22px; }
.chart-panel { flex: 2; min-width: 340px; }
.log-panel { flex: 1; min-width: 260px; }
.panel-header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; flex-wrap: wrap; gap: 10px; }
.panel-title { display: flex; align-items: center; gap: 8px; font-weight: 800; color: var(--navy); font-size: 15px; }
.panel-title .dot { width: 8px; height: 8px; border-radius: 50%; background: var(--orange); display: inline-block; }
.legend-inline { display: flex; gap: 14px; font-size: 12.5px; color: #6a6f87; font-weight: 600; }
.legend-item { display: flex; align-items: center; gap: 6px; }
.legend-item .dot { width: 8px; height: 8px; border-radius: 50%; display: inline-block; }
.legend-item .dot.green { background: var(--green); }
.legend-item .dot.orange { background: var(--orange); }
.link { color: var(--orange); font-size: 13px; font-weight: 700; cursor: pointer; transition: opacity .15s; }
.link:hover { opacity: .75; }

.chart-tooltip { background: #fff; border: 1px solid var(--border); border-radius: 10px; padding: 10px 12px; box-shadow: 0 10px 26px rgba(30,34,60,.14); font-size: 12.5px; }
.chart-tooltip-date { font-weight: 700; color: var(--navy); margin-bottom: 6px; }
.chart-tooltip-row { display: flex; align-items: center; gap: 6px; color: #6a6f87; }
.chart-tooltip-row strong { margin-left: auto; color: #1e2233; }
.chart-tooltip-dot { width: 7px; height: 7px; border-radius: 50%; flex-shrink: 0; }

.empty-state { display: flex; flex-direction: column; align-items: center; justify-content: center; color: #b5b9c9; height: 260px; gap: 10px; }
.empty-state p { margin: 0; font-size: 13.5px; }

.log-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; max-height: 320px; overflow-y: auto; }
.log-item { display: flex; align-items: center; gap: 12px; padding: 10px 12px; border-radius: 12px; transition: background .12s; }
.log-item:hover { background: var(--bg); }
.log-icon { width: 34px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }
.log-icon.receive { background: #e8f8ee; color: var(--green); }
.log-icon.sale { background: var(--orange-light); color: var(--orange); }
.log-body { flex: 1; min-width: 0; }
.log-title { font-weight: 700; font-size: 13px; color: var(--navy); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.log-sub { font-size: 11.5px; color: #9aa0b4; margin-top: 1px; }
.log-time { font-size: 11px; color: #b5b9c9; white-space: nowrap; flex-shrink: 0; }

.skeleton-bar { display: inline-block; border-radius: 6px; background: linear-gradient(90deg, #eef0f4 25%, #f7f8fb 37%, #eef0f4 63%); background-size: 400% 100%; animation: shimmer 1.4s ease infinite; }
@keyframes shimmer { 0% { background-position: 100% 50%; } 100% { background-position: 0 50%; } }

@media (max-width: 768px) {
  .stats-row { grid-template-columns: 1fr; gap: 12px; }
  .chart-panel, .log-panel { min-width: 0; flex-basis: 100%; }
  .panel { padding: 16px; }
}
      `}</style>

      <div className="stats-row">
        {loading && !data ? (
          <>
            {[0, 1, 2].map((i) => (
              <div className="stat-card" key={i}>
                <div style={{ width: '100%' }}>
                  <span className="skeleton-bar" style={{ width: '60%', height: 13, marginBottom: 10 }} />
                  <span className="skeleton-bar" style={{ width: '40%', height: 26 }} />
                </div>
              </div>
            ))}
          </>
        ) : (
          <>
            <div className="stat-card">
              <div>
                <div className="stat-label">Product</div>
                <div className="stat-value">{data?.product_count ?? '—'}</div>
              </div>
              <div className="stat-icon orange"><Package size={22} /></div>
            </div>
            <div className="stat-card">
              <div>
                <div className="stat-label">Low Stock</div>
                <div className="stat-value">{data?.low_stock_count ?? '—'}</div>
              </div>
              <div className="stat-icon orange-outline"><AlertTriangle size={22} /></div>
            </div>
            <div className="stat-card">
              <div>
                <div className="stat-label">Transaction</div>
                <div className="stat-value">{data?.transaction_count ?? '—'}</div>
              </div>
              <div className="stat-icon navy"><ArrowLeftRight size={22} /></div>
            </div>
          </>
        )}
      </div>

      <div className="panels-row">
        <div className="panel chart-panel">
          <div className="panel-header">
            <div className="panel-title"><TrendingUp size={16} color="#EA6C1F" /> Analytics Summary</div>
            <div className="legend-inline">
              <span className="legend-item"><span className="dot green" /> Receive {data?.receive_total ?? 0}</span>
              <span className="legend-item"><span className="dot orange" /> Sale {data?.sale_total ?? 0}</span>
            </div>
          </div>
          {loading && !data ? (
            <span className="skeleton-bar" style={{ width: '100%', height: 320 }} />
          ) : (
            <ResponsiveContainer width="100%" height={320}>
              <AreaChart data={data?.series || []}>
                <defs>
                  <linearGradient id="receiveGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#1e9e57" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#1e9e57" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="saleGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#EA6C1F" stopOpacity={0.25} />
                    <stop offset="100%" stopColor="#EA6C1F" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#eee" />
                <XAxis dataKey="date" tick={{ fontSize: 12, fill: '#8a8fa3' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 12, fill: '#8a8fa3' }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip content={<CustomTooltip />} />
                <Area type="monotone" dataKey="receive" stroke="#1e9e57" strokeWidth={2.5} fill="url(#receiveGradient)" name="Receive" activeDot={{ r: 5 }} />
                <Area type="monotone" dataKey="sale" stroke="#EA6C1F" strokeWidth={2.5} fill="url(#saleGradient)" name="Sale" activeDot={{ r: 5 }} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>

        <div className="panel log-panel">
          <div className="panel-header">
            <div className="panel-title"><Clock size={16} /> Signal Log</div>
            <span className="link" onClick={() => navigate('/transactions')}>History &gt;</span>
          </div>
          {loading && !data ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {[0, 1, 2, 3].map((i) => <span key={i} className="skeleton-bar" style={{ width: '100%', height: 46 }} />)}
            </div>
          ) : (!data?.recent_transactions || data.recent_transactions.length === 0) ? (
            <div className="empty-state">
              <Clock size={28} />
              <p>No transactions in this period</p>
            </div>
          ) : (
            <ul className="log-list">
              {data.recent_transactions.map((t) => (
                <li key={t.id} className="log-item">
                  <div className={`log-icon ${t.type === 'SALE' ? 'sale' : 'receive'}`}>
                    {t.type === 'SALE' ? <ArrowUpFromLine size={15} /> : <ArrowDownToLine size={15} />}
                  </div>
                  <div className="log-body">
                    <div className="log-title">{t.product_name}</div>
                    <div className="log-sub">{t.reference_no} · {t.quantity} {t.type === 'SALE' ? 'sold' : 'received'}</div>
                  </div>
                  <div className="log-time">{new Date(t.created_at).toLocaleDateString()}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  )
}
