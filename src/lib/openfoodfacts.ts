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
  brands?: string | string[]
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
    brand: cleanBrands(p.brands),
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

async function getJson(url: string, signal?: AbortSignal, timeoutMs = 9000) {
  const ctrl = new AbortController()
  const t = window.setTimeout(() => ctrl.abort(), timeoutMs)
  const onAbort = () => ctrl.abort()
  signal?.addEventListener('abort', onAbort)
  try {
    const res = await fetch(url, { signal: ctrl.signal, headers: { Accept: 'application/json' } })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    return await res.json()
  } finally {
    window.clearTimeout(t)
    signal?.removeEventListener('abort', onAbort)
  }
}

/** Produkt gefunden, aber ohne Kalorienangabe – kann der Nutzer selbst ergänzen. */
export interface IncompleteProduct {
  name: string
  brand?: string
  barcode?: string
  imageUrl?: string
}

export interface SearchResult {
  foods: Food[]
  incomplete: IncompleteProduct[]
}

/** Search-a-licious liefert Marken als "xx:Monster" */
function cleanBrands(b: unknown): string | undefined {
  const list = Array.isArray(b) ? b : typeof b === 'string' ? b.split(',') : []
  const first = list.map((x) => String(x).replace(/^[a-z]{2}:/, '').trim()).find(Boolean)
  return first || undefined
}

function split(products: OffProduct[]): SearchResult {
  const foods: Food[] = []
  const incomplete: IncompleteProduct[] = []
  const seen = new Set<string>()
  for (const raw of products) {
    const p = { ...raw, brands: cleanBrands(raw.brands) }
    const key = p.code || `${p.product_name}|${p.brands}`
    if (seen.has(key)) continue
    seen.add(key)
    const f = mapProduct(p)
    if (f) foods.push(f)
    else {
      const name = (p.product_name_de || p.product_name || '').trim()
      if (name) incomplete.push({ name, brand: p.brands, barcode: p.code, imageUrl: p.image_front_small_url || p.image_front_thumb_url })
    }
  }
  return { foods, incomplete: incomplete.slice(0, 5) }
}

/** Neue, schnelle Open-Food-Facts-Suche (Elasticsearch). */
async function searchNew(q: string, signal?: AbortSignal): Promise<OffProduct[]> {
  const params = new URLSearchParams({ q, page_size: '40', langs: 'de,en', fields: FIELDS })
  const data = await getJson(`https://search.openfoodfacts.org/search?${params}`, signal)
  return data.hits ?? []
}

/** Alte Suche – nur noch als Ersatz, sie ist oft überlastet. */
async function searchLegacy(q: string, signal?: AbortSignal): Promise<OffProduct[]> {
  const params = new URLSearchParams({
    search_terms: q,
    search_simple: '1',
    action: 'process',
    json: '1',
    page_size: '30',
    sort_by: 'unique_scans_n',
    lc: 'de',
    fields: FIELDS,
  })
  const data = await getJson(`https://world.openfoodfacts.org/cgi/search.pl?${params}`, signal, 12000)
  return data.products ?? []
}

/** Tippfehler-tolerante Variante: "Schoko crossaint" → "Schoko~ crossaint~" */
export function fuzzyQuery(q: string) {
  return q
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => (w.length >= 4 ? `${w.replace(/[~"]/g, '')}~` : w))
    .join(' ')
}

export async function searchProducts(query: string, signal?: AbortSignal): Promise<SearchResult> {
  const q = query.trim()
  let hits: OffProduct[] | null = null
  try {
    hits = await searchNew(q, signal)
    if (hits.length === 0) {
      const fq = fuzzyQuery(q)
      if (fq !== q) hits = await searchNew(fq, signal)
    }
  } catch (e) {
    if (signal?.aborted) throw e
  }
  if (hits == null || hits.length === 0) {
    try {
      const legacy = await searchLegacy(q, signal)
      if (legacy.length || hits == null) hits = legacy
    } catch (e) {
      if (hits == null) throw e
    }
  }
  return split(hits)
}

export async function lookupBarcode(code: string, signal?: AbortSignal): Promise<{ food: Food | null; incomplete?: IncompleteProduct }> {
  const data = await getJson(
    `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=${FIELDS}`,
    signal,
  )
  if (data.status !== 1 || !data.product) return { food: null }
  const r = split([{ ...data.product, code }])
  return { food: r.foods[0] ?? null, incomplete: r.incomplete[0] }
}
