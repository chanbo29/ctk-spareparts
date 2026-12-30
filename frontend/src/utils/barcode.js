import api from '../api/axios'

/** Finds the product whose barcode (sku) matches the scanned code exactly. Returns null if none. */
export async function findProductByBarcode(raw) {
  const code = String(raw || '').trim()
  if (!code) return null
  const { data } = await api.get(`/products/?search=${encodeURIComponent(code)}&page_size=20`)
  const list = data.results || data
  const lower = code.toLowerCase()
  return list.find((p) => String(p.sku).toLowerCase() === lower) || null
}
