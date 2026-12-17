// Session-only snapshot promises. Never keep a failed read or let a late
// response refill a slot invalidated by a write, logout or team change.
const reads = new Map()
const FRESH_MS = 8000

export function forget(...keys) {
  for (const key of keys) reads.delete(key)
}

export function forgetTeams() {
  forget('team','gallery','overview')
  for (const key of reads.keys()) if (key.startsWith('room:')) reads.delete(key)
}

export function peekRead(key) {
  const entry=reads.get(key)
  return entry && entry.expires>Date.now() ? entry.value : undefined
}

export function cacheRead(key, value) {
  reads.set(key, { value, promise:Promise.resolve(value), expires:Date.now()+FRESH_MS })
}

export function resetReads(initial = {}) {
  reads.clear()
  if (initial.personal && !initial.personal.galleryUnavailable) cacheRead('personal', initial.personal)
  if (Array.isArray(initial.overview)) cacheRead('overview', initial.overview)
  if (Array.isArray(initial.orders)) cacheRead('orders', initial.orders)
  if ('team' in initial) cacheRead('team', initial.team)
  if (initial.team === null) cacheRead('gallery', null)
}

export function readOnce(key, load, persist) {
  const previous = reads.get(key)
  if (previous && previous.expires > Date.now()) return previous.promise
  const entry = { expires: Infinity }
  reads.set(key, entry)
  entry.promise = load().then(value => {
    if (reads.get(key) !== entry) return value
    entry.value = value
    entry.expires = Date.now() + (key === 'products' ? 20000 : key === 'orders' ? 120000 : FRESH_MS)
    if (persist) {
      try { persist(value) } catch { console.warn('本机缓存写入失败') }
    }
    if (key === 'team' && !value && !reads.has('gallery')) reads.set('gallery', entry)
    if (value?.galleryUnavailable) forget(key)
    else if (key === 'gallery') reads.set('team', entry)
    return value
  }).catch(error => {
    if (reads.get(key) === entry) forget(key)
    throw error
  })
  return entry.promise
}
