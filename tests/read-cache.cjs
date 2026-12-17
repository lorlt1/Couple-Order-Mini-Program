const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')

let session = { userId: 'alice' }
let now = 0
let active = 'family'
let nextRead
const storage = new Map()
const calls = []
let products = [{ id: 'a', desc: '少冰' }]
const orders = [{ id: 'one', items: [{ id: 'a' }] }]
const ctx = vm.createContext({
  console, getSession: () => session, isCloudReady: () => true,
  Date: { now: () => now },
  uni: {
    getStorageSync: key => structuredClone(storage.get(key)),
    setStorageSync: (key, rows) => storage.set(key, structuredClone(rows))
  },
  wx: { cloud: { async callFunction({ data }) {
    calls.push(data.operation || data.action)
    if (nextRead) {
      const task = nextRead
      nextRead = null
      return task()
    }
    let result
    switch (data.action) {
      case 'listProducts': result = products; break
      case 'listOrders': result = orders; break
      case 'personalList': result = {personal:true,items:[]}; break
      case 'addProduct': products.unshift(data.product); result = data.product; break
      case 'shoppingList':
        if (data.operation === 'switch') active = data.listKey
        result = { listKey: data.listKey || active }
        if (data.includeHistory) result.archivedPurchases = []
        break
      default: throw Error(data.action)
    }
    return { result: { ok: true, data: structuredClone(result) } }
  } } }
})
for (const file of ['reads', 'menuApi']) {
  const code = fs.readFileSync(path.join(__dirname, '../src/utils/', file + '.js'), 'utf8')
  vm.runInContext(code.replace(/^import .*$/gm, '').replace(/^export /gm, ''), ctx)
}
const { listOrders, listProducts, personalList, getShoppingList, resetReads, getOverview, addProduct } =
  vm.runInContext('({listOrders,listProducts,personalList,getShoppingList,resetReads,getOverview,addProduct})', ctx)

async function main() {
  resetReads({ orders, team: null })
  await Promise.all([listOrders(), getShoppingList('get', { withStickers: true })])
  assert.equal(calls.length, 0)
  resetReads()
  await Promise.all([listOrders(),listOrders(),listOrders()])
  assert.deepEqual(calls, ['listOrders'])
  await Promise.all([personalList(),personalList()])
  assert.equal(calls.filter(c => c === 'get').length,1)
  await personalList('add')
  assert.equal((await personalList()).personal,true)
  assert.equal(calls.filter(c => c === 'get').length,1)
  await getOverview()
  await getShoppingList('claim',{listKey:'family'})
  await getOverview()
  assert.equal(calls.filter(c=>c==='overview').length,2)
  now += 8100
  await listOrders()
  assert.equal(calls.filter(c => c === 'listOrders').length,1)
  now += 120000
  await listOrders()
  assert.equal(calls.filter(c => c === 'listOrders').length, 2)
  const room = await getShoppingList()
  assert.equal(room.listKey, 'family')
  const rich = await getShoppingList('get', { withStickers: true })
  assert.equal(rich.archivedPurchases.length, 0)
  assert.equal(await getShoppingList('get', { includeHistory: true }), rich)
  await getShoppingList('switch', { listKey: 'trip' })
  assert.equal((await getShoppingList()).listKey, 'trip')
  assert.equal((await getShoppingList('get', { listKey: 'family' })).listKey, 'family')
  assert.equal((await getShoppingList()).listKey, 'trip')
  const targeted = (listKey, fresh=false) => getShoppingList('get', {listKey,withStickers:true},fresh)
  const before = calls.length
  const [a,b] = await Promise.all([targeted('trip'),targeted('trip')])
  assert.equal(a,b)
  assert.equal(calls.length,before+1)
  assert.equal((await targeted('family')).listKey,'family')
  assert.notEqual(await targeted('trip',true),a)
  const current = await targeted('trip')
  await getShoppingList('claim',{listKey:'trip'})
  assert.notEqual(await targeted('trip'),current)
  now += 8100
  const expired = calls.length
  await targeted('trip')
  assert.equal(calls.length,expired+1)
  active = 'picnic'
  assert.equal((await getShoppingList('get', {}, true)).listKey, 'picnic')
  nextRead = () => { throw Error('offline') }
  await assert.rejects(getShoppingList('get', {}, true), /offline/)
  assert.equal((await getShoppingList()).listKey, 'picnic')

  function delayedRead() {
    let finish
    nextRead = () => new Promise(resolve => {
      finish = () => resolve({ result: {ok:true, data:[{ id: 'stale' }] } })
    })
    return () => finish()
  }
  resetReads()
  const finish = delayedRead()
  const old = listProducts()
  await Promise.resolve()
  await addProduct({ id: 'b' })
  finish()
  await old
  assert.equal(storage.get('cornMenuProducts:alice')[0].id, 'b')
  assert.equal((await listProducts())[0].id, 'b')

  resetReads()
  const late = delayedRead()
  const pending = listProducts()
  await Promise.resolve()
  session = { userId: 'bob' }
  resetReads()
  products = [{id: 'private'}]
  late()
  await assert.rejects(pending, {code:'invalid-session'})
  assert.equal((await listProducts())[0].id, 'private')
  assert.equal(storage.get('cornMenuProducts:alice')[0].id, 'b')
  console.log('PASS preloading, merging, expiry, forced refresh, writes, late reads, offline retry, team and user isolation')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
