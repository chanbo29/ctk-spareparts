// Styled Excel (.xlsx) export used by Products, Inventory and Transactions.
// Requires:  npm install exceljs
const HEAD_BG = 'FFD9D9D9'
const TOTAL_BG = 'FFF2F2F2'
const BORDER = 'FF999999'
const FONT = 'Khmer UI' // ships with Windows; falls back automatically elsewhere
const BLACK = 'FF000000'

const thin = { style: 'thin', color: { argb: BORDER } }
const box = { top: thin, left: thin, bottom: thin, right: thin }

const colLetter = (n) => {
  let s = ''
  while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26) }
  return s
}

/**
 * @param {object}   opts
 * @param {string}   opts.fileName     e.g. 'products'
 * @param {string}   opts.sheetName    e.g. 'Products'
 * @param {string}   opts.title        banner title, e.g. 'Product List'
 * @param {string[]} [opts.info]       small lines under the title (filters, etc.)
 * @param {Array}    opts.columns      [{ header, key, width, align, format, badge }]
 *                                     badge: { VALUE: { fg, bg } } colours a cell by its text
 *                                     format: Excel number format, e.g. '#,##0' or '$#,##0.00'
 * @param {Array}    opts.rows         array of objects keyed by column.key
 * @param {Array}    [opts.totals]     [{ key, label? }] – SUM row at the bottom for these keys
 * @param {string}   [opts.exportedBy]
 */
export async function exportExcel({ fileName, sheetName, title, info = [], columns, rows, totals = [], exportedBy = '' }) {
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  wb.creator = 'CTK Spare Parts'
  wb.created = new Date()
  const ws = wb.addWorksheet(sheetName, {
    views: [{ showGridLines: false }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: .4, right: .4, top: .5, bottom: .5, header: .3, footer: .3 } },
    headerFooter: { oddFooter: '&LCTK Spare Parts&CPage &P of &N&R&D' },
  })
  const n = columns.length
  const last = colLetter(n)
  // auto-fit each column to its longest value (header included)
  const textLen = (v) => String(v ?? '').length
  columns.forEach((c, i) => {
    let w = textLen(c.header)
    rows.forEach((row) => {
      let v = row[c.key]
      if (typeof v === 'number' && c.format) v = v.toLocaleString(undefined, { minimumFractionDigits: c.format.includes('.00') ? 2 : 0 }) + (c.format.startsWith('$') ? '$' : '')
      w = Math.max(w, textLen(v))
    })
    if (totals.some((x) => x.key === c.key)) w = Math.max(w, 12)
    ws.getColumn(i + 1).width = Math.min(Math.max(w + 4, 8), 60)
  })

  // --- Title ----------------------------------------------------------------
  ws.mergeCells(`A1:${last}1`)
  const t = ws.getCell('A1')
  t.value = `CTK Spare Parts - ${title}`
  t.font = { name: FONT, size: 16, bold: true, color: { argb: BLACK } }
  t.alignment = { vertical: 'middle', horizontal: 'center' }
  ws.getRow(1).height = 30

  // meta lines
  const now = new Date()
  const stamp = now.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' +
    now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
  const meta = [
    `Exported: ${stamp}${exportedBy ? `   |   By: ${exportedBy}` : ''}   |   Total records: ${rows.length.toLocaleString()}`,
    ...info,
  ]
  let r = 2
  meta.forEach((line) => {
    ws.mergeCells(`A${r}:${last}${r}`)
    const c = ws.getCell(`A${r}`)
    c.value = line
    c.font = { name: FONT, size: 10, color: { argb: 'FF555555' } }
    c.alignment = { vertical: 'middle', horizontal: 'center' }
    ws.getRow(r).height = 17
    r++
  })
  ws.getRow(r).height = 6 // spacer
  r++

  // --- Header row -----------------------------------------------------------
  const headerRow = r
  const hr = ws.getRow(headerRow)
  hr.height = 24
  columns.forEach((c, i) => {
    const cell = hr.getCell(i + 1)
    cell.value = c.header
    cell.font = { name: FONT, size: 11, bold: true, color: { argb: BLACK } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: HEAD_BG } }
    cell.alignment = { vertical: 'middle', horizontal: 'center' }
    cell.border = box
  })

  // --- Data rows ------------------------------------------------------------
  rows.forEach((row, idx) => {
    const rr = ws.getRow(headerRow + 1 + idx)
    rr.height = 20
    columns.forEach((c, i) => {
      const cell = rr.getCell(i + 1)
      let v = row[c.key]
      if (v === undefined || v === null || v === '') v = ''
      cell.value = v
      cell.font = { name: FONT, size: 11, color: { argb: BLACK } }
      cell.alignment = { vertical: 'middle', horizontal: 'center' }
      cell.border = box
      if (c.format) cell.numFmt = c.format
    })
  })

  // --- Totals ---------------------------------------------------------------
  const firstData = headerRow + 1
  const lastData = headerRow + rows.length
  if (totals.length && rows.length) {
    const tr = ws.getRow(lastData + 1)
    tr.height = 22
    columns.forEach((c, i) => {
      const cell = tr.getCell(i + 1)
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: TOTAL_BG } }
      cell.border = box
      cell.font = { name: FONT, size: 11, bold: true, color: { argb: BLACK } }
      const tot = totals.find((x) => x.key === c.key)
      if (tot) {
        const L = colLetter(i + 1)
        cell.value = { formula: `SUM(${L}${firstData}:${L}${lastData})` }
        if (c.format) cell.numFmt = c.format
        cell.alignment = { vertical: 'middle', horizontal: 'center' }
      }
    })
    const lab = tr.getCell(1)
    lab.value = 'TOTAL'
    lab.alignment = { vertical: 'middle', horizontal: 'center' }
  }

  // freeze header, enable filter, repeat header on every printed page
  ws.views = [{ state: 'frozen', ySplit: headerRow, showGridLines: false }]
  if (rows.length) ws.autoFilter = { from: { row: headerRow, column: 1 }, to: { row: lastData, column: n } }
  ws.pageSetup.printTitlesRow = `${headerRow}:${headerRow}`

  const buf = await wb.xlsx.writeBuffer()
  const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${fileName}_${new Date().toISOString().slice(0, 10)}.xlsx`
  a.click()
  URL.revokeObjectURL(url)
}

// Kept for compatibility: plain export uses no status colours.
export const BADGES = { type: {}, stock: {} }
