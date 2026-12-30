import React, { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import api from '../api/axios'

function formatDateOnly(iso) {
  const d = new Date(iso)
  const dd = String(d.getDate()).padStart(2, '0')
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  return `${dd}/${mm}/${d.getFullYear()}`
}

const sharedStyle = `
  html, body { margin: 0; background: #fff; }
  .print-page { font-family: 'Khmer OS', 'Noto Sans Khmer', Arial, sans-serif; padding: 32px; color: #000; max-width: 760px; margin: 0 auto; }
  h1 { text-align: center; font-size: 20px; margin: 0 0 4px; }
  .sub { text-align: center; font-size: 13px; margin-bottom: 24px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 24px; }
  th, td { border: 1px solid #000; padding: 6px 9px; font-size: 12.5px; }
  th { background: #f5f5f5; text-align: center; }
  td.center { text-align: center; }
  .summary-label { text-align: right; font-weight: bold; }
  .summary { display: flex; justify-content: flex-end; gap: 28px; font-size: 13px; margin-bottom: 40px; }
  .summary b { margin-left: 4px; }
  .sign-row { display: flex; justify-content: space-around; margin-top: 40px; text-align: center; font-size: 13px; }
  .sign-line { border-top: 1px solid #000; width: 160px; margin: 55px auto 6px; }
  @media print { .print-page { padding: 10px; } }
`

export default function PrintHistory() {
  const [params] = useSearchParams()
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const typeFilter = params.get('type') // 'RECEIVE' | 'SALE' | null

  useEffect(() => {
    document.title = 'Transaction History'
    const qp = new URLSearchParams()
    ;['search', 'type', 'days', 'ordering'].forEach((k) => {
      if (params.get(k)) qp.set(k, params.get(k))
    })
    qp.set('page_size', 5000)
    api.get(`/transactions/?${qp.toString()}`)
      .then(({ data }) => setRows(data.results || data))
      .catch(() => setError('Could not load transaction history.'))
  }, [])

  useEffect(() => {
    if (rows && rows.length > 0) {
      const timer = setTimeout(() => window.print(), 300)
      return () => clearTimeout(timer)
    }
  }, [rows])

  if (error) return <div style={{ padding: 40, fontFamily: 'Arial, sans-serif' }}>{error}</div>
  if (rows === null) return null
  if (rows.length === 0) return <div style={{ padding: 40, fontFamily: 'Arial, sans-serif' }}>No transactions match the current filters.</div>

  const now = new Date()
  const dateLine = `ថ្ងៃទី ${now.getDate()} ខែ ${String(now.getMonth() + 1).padStart(2, '0')} ឆ្នាំ ${now.getFullYear()}`

  // Single-type filter (Receive-only or Sale-only): use the clean single-purpose slip format.
  if (typeFilter === 'RECEIVE' || typeFilter === 'SALE') {
    const totalQty = rows.reduce((s, t) => s + t.quantity, 0)
    const title = typeFilter === 'RECEIVE' ? 'បញ្ជីស្នើសុំបញ្ចេញគ្រឿងបន្លាស់' : 'បញ្ជីលក់ចេញគ្រឿងបន្លាស់'
    return (
      <div className="print-page">
        <style>{sharedStyle}</style>
        <h1>{title}</h1>
        <div className="sub">{dateLine}</div>
        <table>
          <thead>
            <tr><th>ល.រ</th><th>បរិយាយមុខទំនិញ</th><th>លេខកូដ</th><th>ឯកតា</th><th>បរិមាណ</th><th>ចំណាំ</th></tr>
          </thead>
          <tbody>
            {rows.map((t, i) => (
              <tr key={t.id}>
                <td className="center">{i + 1}</td>
                <td>{t.product_name}</td>
                <td className="center">{t.product_sku}</td>
                <td className="center">{t.product_unit || 'Pcs'}</td>
                <td className="center">{t.quantity}</td>
                <td></td>
              </tr>
            ))}
            <tr>
              <td colSpan={2} className="summary-label">មុខទំនិញសរុប</td>
              <td className="center">{rows.length}</td>
              <td className="summary-label">បរិមាណសរុប</td>
              <td className="center">{totalQty}</td>
              <td></td>
            </tr>
          </tbody>
        </table>
        <div className="sign-row">
          <div>ភ្នាក់ងារ<div className="sign-line" />ហត្ថលេខា</div>
          <div>ប្រធានហាង<div className="sign-line" />ហត្ថលេខា</div>
        </div>
      </div>
    )
  }

  // Mixed types (no type filter applied): use the general history format with Type/Date columns.
  const receiveQtyTotal = rows.filter((t) => t.type === 'RECEIVE').reduce((s, t) => s + t.quantity, 0)
  const saleQtyTotal = rows.filter((t) => t.type === 'SALE').reduce((s, t) => s + t.quantity, 0)

  return (
    <div className="print-page">
      <style>{sharedStyle}</style>
      <h1>បញ្ជីប្រវត្តិប្រតិបត្តិការស្តុក</h1>
      <div className="sub">{dateLine}</div>
      <table>
        <thead>
          <tr><th>ល.រ</th><th>បរិយាយមុខទំនិញ</th><th>លេខកូដ</th><th>ប្រភេទ</th><th>បរិមាណ</th><th>កាលបរិច្ឆេទ</th></tr>
        </thead>
        <tbody>
          {rows.map((t, i) => (
            <tr key={t.id}>
              <td className="center">{i + 1}</td>
              <td>{t.product_name}</td>
              <td className="center">{t.product_sku}</td>
              <td className="center">{t.type === 'RECEIVE' ? 'ទទួលចូល' : 'លក់ចេញ'}</td>
              <td className="center">{t.quantity}</td>
              <td className="center">{formatDateOnly(t.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="summary">
        <span>ចំនួនប្រតិបត្តិការ<b>{rows.length}</b></span>
        <span>ទទួលចូលសរុប<b>{receiveQtyTotal}</b></span>
        <span>លក់ចេញសរុប<b>{saleQtyTotal}</b></span>
      </div>
      <div className="sign-row">
        <div>ភ្នាក់ងារ<div className="sign-line" />ហត្ថលេខា</div>
        <div>ប្រធានហាង<div className="sign-line" />ហត្ថលេខា</div>
      </div>
    </div>
  )
}