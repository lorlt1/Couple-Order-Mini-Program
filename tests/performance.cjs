/* Repeatable CPU and mocked I/O benchmark. Does not measure device rendering. */
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const assert = require('node:assert/strict')
const { execFileSync } = require('node:child_process')
const root = path.resolve(__dirname, '..')
const source = file => fs.readFileSync(path.join(root, file), 'utf8')
const median = samples => samples.sort((a,b) => a - b)[Math.floor(samples.length / 2)]
const round = n => +n.toFixed(2)
const strip = text => text.replace(/^import [\s\S]*? from ['"][^'"]+['"]\s*$/gm, '').replace(/^export /gm, '')

if (process.argv[2] === 'module') {
  const file = path.join(root, 'cloudfunctions/menuApi/index.js')
  const load = require('node:module').createRequire(file)
  const cloud = { init() {}, database: () => ({ collection: () => ({}) }) }
  const program = new vm.Script(fs.readFileSync(file, 'utf8'))
  const context = vm.createContext({ exports: {}, process, Buffer, console, require: n => n === 'wx-server-sdk' ? cloud : load(n) })
  const start = performance.now()
  program.runInContext(context)
  console.log(performance.now() - start)
  process.exit(0)
}
const products = Array.from({ length: 100 }, (_,i) => ({
  category: i % 5, name: '牛奶' + i, brand: '玉米', id: 'p' + i, desc: '无糖', price: 5
}))
const orders = products.map(item => ({ id: 'o-' + item.id, items: [item], createdAt: Date.now() }))
const team = { listKey: 'team1', teamName: '家庭', items: products.map(item => ({ ...item, status: 'pending' })) }
const session = { userId: 'wx-' + 'a'.repeat(32) }
const delay = Number(process.env.MOCK_MS || 80)
let calls = 0
let writes = 0
const ctx = vm.createContext({
  ...require('vue'), console, products, onShow() {}, isCloudReady: () => true, getSession: () => session,
  uni: { setStorageSync() { writes++ }, getStorageSync() {} },
  wx: { cloud: { async callFunction({ data }) {
    calls++
    await new Promise(resolve => setTimeout(resolve, delay))
    return { result: { ok: true, data: structuredClone(
      data.action === 'personalList' ? {...team,personal:true} : data.action === 'listOrders' ? orders : data.action === 'listProducts' ? products : data.operation === 'overview' ? [team] : team
    ) } }
  } } }
})
function benchSearch() {
  const page = source('src/pages/library/library.vue').split('<script setup>')[1].split('</script>')[0]
  const run = vm.runInContext('(function(){' + strip(page) + '\n' +
    'menuItems.value = normalizeProductList(products); return k => {search.value=k; return filteredList.value.length} })()', ctx)
  const keywords = ['牛','牛奶','牛奶1','玉米','无糖','果茶','不存在','']
  const expected = [100,100,11,100,100,20,0,100]
  const samples = []
  for (let i = 0; i < 12; i++) {
    const start = performance.now()
    for (let j = 0; j < 5; j++) assert.deepEqual(keywords.map(run), expected)
    if (i >= 3) samples.push(performance.now() - start)
  }
  return round(median(samples))
}
async function main() {
  const cold = Array.from({length: 5}, () => Number(execFileSync(process.execPath,[__filename,'module'])))
  console.log({ moduleInitMs: round(median(cold)), search40Ms: benchSearch() })
  for (const file of ['reads','menuApi']) {
    if (fs.existsSync(path.join(root,'src/utils/'+file+'.js'))) vm.runInContext(strip(source('src/utils/'+file+'.js')),ctx)
  }
  Object.assign(ctx, vm.runInContext('({listOrders, listProducts})', ctx))
  const home = () => Promise.all([ctx.getOverview(),ctx.personalList()])
  const shopping = () => Promise.all([ctx.personalList(),ctx.listProducts()])
  const stats = () => Promise.all([ctx.listOrders(),ctx.personalList()])
  const start = performance.now()
  const [data] = await home()
  assert.equal(data[0].items.length,100)
  console.log({ mockDelayMs: delay, firstHomeDataMs: round(performance.now()-start), calls })
  const samples = []
  for (let i=0; i<6; i++) {
    const then = performance.now()
    const [room,menu] = await shopping()
    const [records] = await stats()
    const [,current] = await home()
    assert.equal(menu.length + room.items.length + records.length + current.items.length,400)
    samples.push(performance.now()-then)
  }
  console.log({ firstLoopMs: round(samples[0]), repeatLoopMs: round(median(samples.slice(1))), totalCalls: calls, syncWrites: writes })
  const reads=[]
  for(let i=0;i<5;i++) {
    await ctx.personalList('add',{itemId:'test-'+i})
    const n=calls,start=performance.now()
    await ctx.personalList()
    reads.push(performance.now()-start)
    assert.equal(calls,n)
  }
  console.log({medianReadAfterSaveMs:round(median(reads)),extraCalls:0})
}
main().catch(e => { console.error(e); process.exitCode = 1 })
