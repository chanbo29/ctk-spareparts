import React, { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import api from '../api/axios'

export default function PrintTransaction() {
  const { id } = useParams()
  const [t, setT] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    api.get(`/transactions/${id}/`)
      .then(({ data }) => { setT(data); document.title = data.reference_no })
      .catch(() => setError('Could not load this transaction.'))
  }, [id])

  useEffect(() => {
    if (t) {
      const timer = setTimeout(() => window.print(), 300)
      return () => clearTimeout(timer)
    }
  }, [t])

  if (error) return <div style={{ padding: 40, fontFamily: 'Arial, sans-serif' }}>{error}</div>
  if (!t) return null

  return (
    <div className="print-page">
      <style>{`
        html, body { margin: 0; background: #fff; }
        .print-page { font-family: 'Khmer OS', 'Noto Sans Khmer', Arial, sans-serif; padding: 32px; color: #000; max-width: 700px; margin: 0 auto; }
        h1 { text-align: center; font-size: 20px; margin: 0 0 4px; }
        .sub { text-align: center; font-size: 13px; margin-bottom: 24px; }
        table { width: 100%; border-collapse: collapse; margin-bottom: 50px; }
        th, td { border: 1px solid #000; padding: 7px 10px; font-size: 13px; }
        th { background: #f5f5f5; text-align: center; }
        td.center { text-align: center; }
        .summary-label { text-align: right; font-weight: bold; }
        .sign-row { display: flex; justify-content: space-around; margin-top: 50px; text-align: center; font-size: 13px; }
        .sign-line { border-top: 1px solid #000; width: 160px; margin: 55px auto 6px; }
        @media print { .print-page { padding: 10px; } }
      `}</style>
      <h1>បញ្ជីស្នើសុំបញ្ចេញគ្រឿងបន្លាស់</h1>
      <div className="sub">
        {(() => {
          const d = new Date(t.created_at)
          return `ថ្ងៃទី ${d.getDate()} ខែ ${String(d.getMonth() + 1).padStart(2, '0')} ឆ្នាំ ${d.getFullYear()}`
        })()}
      </div>
      <table>
        <thead>
          <tr><th>ល.រ</th><th>បរិយាយមុខទំនិញ</th><th>លេខកូដ</th><th>ឯកតា</th><th>បរិមាណ</th><th>ចំណាំ</th></tr>
        </thead>
        <tbody>
          <tr>
            <td className="center">1</td>
            <td>{t.product_name}</td>
            <td className="center">{t.product_sku}</td>
            <td className="center">{t.product_unit || 'Pcs'}</td>
            <td className="center">{t.quantity}</td>
            <td></td>
          </tr>
          <tr>
            <td colSpan={2} className="summary-label">មុខទំនិញសរុប</td>
            <td className="center">1</td>
            <td className="summary-label">បរិមាណសរុប</td>
            <td className="center">{t.quantity}</td>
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