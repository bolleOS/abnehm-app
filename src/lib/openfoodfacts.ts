import type { Food } from '../db'

const FIELDS = [
  'code',
  'product_name',
  'product_name_de',
  'brands',
  'nutriments',
  'serving_quantity',
  'serving_size',
  'quantity',
  'image_front_small_url',
  'image_front_thumb_url',
  'nutriscore_grade',
].join(',')

interface OffProduct {
  code?: string
  product_name?: string
  product_name_de?: string
  brands?: string
  serving_quantity?: number | string
  serving_size?: string
  image_front_small_url?: string
  image_front_thumb_url?: string
  nutriscore_grade?: string
  nutriments?: Record<string, number | string | undefined>
}

function num(v: unknown): number | undefined {
  const n = typeof v === 'string' ? parseFloat(v.replace(',', '.')) : (v as number)
  return typeof n === 'number' && isFinite(n) ? n : undefined
}

export function mapProduct(p: OffProduct): Food | null {
  const n = p.nutriments ?? {}
  let kcal = num(n['energy-kcal_100g'])
  if (kcal == null) {
    const kj = num(n['energy_100g']) ?? num(n['energy-kj_100g'])
    if (kj != null) kcal = kj / 4.184
  }
  const name = (p.product_name_de || p.product_name || '').trim()
  if (!name || kcal == null) return null
  const serving = num(p.serving_quantity)
  return {
    name,
    brand: p.brands?.split(',')[0]?.trim() || undefined,
    barcode: p.code,
    kcal: Math.round(kcal),
    protein: num(n['proteins_100g']) ?? 0,
    carbs: num(n['carbohydrates_100g']) ?? 0,
    fat: num(n['fat_100g']) ?? 0,
    sugar: num(n['sugars_100g']),
    fiber: num(n['fiber_100g']),
    servingG: serving && serving > 0 ? serving : undefined,
    servingName: serving && serving > 0 ? p.serving_size || 'Portion' : undefined,
    imageUrl: p.image_front_small_url || p.image_front_thumb_url || undefined,
    nutriscore: p.nutriscore_grade && /^[a-e]$/.test(p.nutriscore_grade) ? p.nutriscore_grade : undefined,
    source: 'off',
  }
}

async function getJson(url: string, signal?: AbortSignal) {
  const res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res.json()
}

export async function searchProducts(query: string, signal?: AbortSignal): Promise<Food[]> {
  const params = new URLSearchParams({
    search_terms: query,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '30',
    sort_by: 'unique_scans_n',
    lc: 'de',
    cc: 'de',
    tagtype_0: 'countries',
    tag_contains_0: 'contains',
    tag_0: 'germany',
    fields: FIELDS,
  })
  const data = await getJson(`https://de.openfoodfacts.org/cgi/search.pl?${params}`, signal)
  const products: OffProduct[] = data.products ?? []
  return products.map(mapProduct).filter((f): f is Food => f != null)
}

export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<Food | null> {
  const data = await getJson(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`,
    signal,
  )
  if (data.status !== 1 || !data.product) return null
  return mapProduct({ ...data.product, code })
}
