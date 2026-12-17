const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const file = name => path.resolve(__dirname, '..', name)
const entry = file('cloudfunctions/menuApi/index.js')
const load = require('node:module').createRequire(entry)
let openid = 'alice'
const legacyId = 'user-123-abc'
const profiles = new Map()
const rows = {
  orders: [{ id: 'first', createdBy: 'alice', userId: legacyId },
    { id: 'second', createdBy: 'bob', userId: 'user-456-abc' }],
  products: [],
  users: [{ userId: legacyId, account: 'old', passwordHash: 'legacy' }]
}
const db = {
  collection(name) {
    return {
      doc(id) { return {
        async get() { return { data:profiles.get(id) || null } },
        async set({data}) { assert.equal(name,'shoppingHouseholds');profiles.set(id, data) }
      } },
      where(query) {
        return {
          limit() { return this },
          orderBy() { return this },
          async get() {
            return { data: (rows[name] || []).filter(row =>
              Object.entries(query).every(([key, value]) => row[key] === value)) }
          }
        }
      },
      async add({ data }) { rows[name].push(data) }
    }
  }
}
const cloud = { init() {}, database: () => db, getWXContext: () => ({ OPENID: openid }) }
const server = {
  exports: {}, console, Buffer, setTimeout, clearTimeout, process: { env: { ADMIN_OPENIDS: 'owner' } },
  require: name => name === 'wx-server-sdk' ? cloud : load(name)
}
vm.runInNewContext(fs.readFileSync(entry, 'utf8'), server)
const run = server.exports.main
const storage = new Map([
  ['cornMenuSession', { userId: legacyId, account: 'old', role: 'admin' }],
  ['cornShoppingList:' + legacyId, [{ id: 'a' }, { id: 'b' }]],
  ['cornShoppingList:' + legacyId + ':preferences', [{ id: 'p' }]]
])
const calls = []
const uni = {
  getStorageSync: key => storage.get(key),
  setStorageSync: (key, value) => storage.set(key, value),
  removeStorageSync: key => storage.delete(key)
}
function boot() {
  const client = {
    uni, isCloudReady: () => true,
    wx: { cloud: { async callFunction({ name, data }) {
      assert.equal(name, 'menuApi')
      calls.push(data)
      return { result: await run(data) }
    } } }
  }
  vm.runInNewContext(fs.readFileSync(file('src/utils/reads.js'), 'utf8').replace(/^export /gm, ''), client)
  vm.runInNewContext(fs.readFileSync(file('src/utils/stickers.js'), 'utf8').replace(/^export /gm, ''), client)
  const src = fs.readFileSync(file('src/utils/auth.js'), 'utf8')
  vm.runInNewContext(src.replace(/^import .*$/gm, '').replace(/^export /gm, ''), client)
  return client
}

async function test() {
  const login = { action: 'wechatLogin', legacyId, openid: 'owner', adminCode: 'admin' }
  const alice = (await run(login)).data
  assert.match(alice.userId, /^wx-[0-9a-f]{32}$/)
  assert.equal(alice.legacyId, legacyId)
  assert.equal(alice.role, 'user')
  for (const action of ['clearAllData', 'updateOrderStatus', 'registerOrderNotifier']) {
    assert.equal((await run({ ...login, action })).code, 'permission-denied')
  }
  assert.equal((await run({ action: 'registerUser' })).code, 'wechat-login-required')
  assert.equal((await run({ action: 'loginUser', account: 'old', passwordHash: 'legacy' })).data.userId, legacyId)
  const product = { userId: 'forged', createdBy: 'bob', name: '牛奶', price: 3 }
  assert.equal((await run({ action: 'addProduct', product })).data.userId, alice.userId)
  assert.equal(rows.products[0].createdBy, 'alice')
  assert.equal((await run({ action: 'listOrders', userId: 'user-456-abc' })).data.length, 1)
  const key = 'cornShoppingList:' + alice.userId
  storage.set(key, [{ id: 'a', name: 'new' }])
  const app = boot()
  assert.equal(app.shouldResumeLogin(), false)
  assert.equal(app.getSession(), null)
  const [session, again] = await Promise.all([app.loginWithWechat(), app.loginWithWechat()])
  assert.equal(session, again)
  assert.equal(calls.length, 1)
  const preloaded = await app.readOnce('personal', () => assert.fail('missing private list'))
  assert.equal(preloaded.personal,true)
  assert.equal((await app.readOnce('overview',()=>assert.fail('missing overview'))).length,0)
  assert.deepEqual(Object.keys(calls[0]).sort(), ['action', 'legacyId', 'preload'])
  assert.equal(session.account, 'old')
  assert.equal(app.switchMode, undefined)
  assert.equal(app.getEntryPage(), '/pages/home/home')
  assert.equal(storage.get(key).length, 2)
  assert.equal(storage.get(key)[0].name, 'new')
  assert.equal(storage.get(key + ':preferences')[0].id, 'p')
  storage.set(key, [])
  const image = new (load('jimp').Jimp)({width:30, height:30, color:0x889922ff})
  const avatar = (await image.getBuffer('image/png')).toString('base64')
  const save = {action:'saveWechatProfile',nickname:'微信昵称',avatar,userId:'bob',openid:'bob'}
  const result = await run(save)
  assert(result.ok, result.message)
  assert(result.data.avatar.startsWith('data:image/jpeg;base64,'))
  assert.equal((await load('jimp').Jimp.read(Buffer.from(result.data.avatar.split(',')[1],'base64'))).width,160)
  assert.equal((await run({...save,avatar:'bad'})).code,'avatar-invalid')
  assert.equal((await run({...save,nickname:' '})).code,'profile-invalid')
  assert.equal((await run({...save,nickname:'小玉',avatar:undefined})).data.avatar,result.data.avatar)
  const reopened = boot()
  assert.equal(reopened.shouldResumeLogin(), true)
  assert.equal(reopened.getSession(), null)
  assert.equal((await reopened.loginWithWechat()).userId, session.userId)
  assert.equal(storage.get(key).length, 0)
  assert.equal(reopened.getSession().account,'小玉')
  assert.equal(reopened.getSession().avatar,result.data.avatar)
  assert.equal((await run({...save,avatar:''})).data.avatar,'')
  reopened.logout()
  assert.equal(reopened.shouldResumeLogin(), false)
  assert.equal(reopened.getSession(), null)
  openid = 'bob'
  const bob = await reopened.loginWithWechat()
  assert.notEqual(bob.userId, alice.userId)
  assert.equal(bob.account, '微信用户')
  assert.equal(bob.avatar,'')
  assert.equal(bob.hasProfile,false)
  assert.equal(storage.has('cornShoppingList:' + bob.userId), false)
  assert.equal((await run({ action: 'listProducts', userId: alice.userId })).data.length, 0)
  assert.equal((await run({ action: 'listOrders', userId: alice.userId })).data[0].id, 'second')
  reopened.logout()
  openid = ''
  await assert.rejects(reopened.loginWithWechat(), /微信身份/)
  openid = 'owner'
  const delayed = reopened.loginWithWechat()
  reopened.logout()
  await assert.rejects(delayed, /取消登录/)
  assert.equal(reopened.shouldResumeLogin(), false)
  await reopened.loginWithWechat()
  assert.equal(reopened.getEntryPage(),'/pages/home/home')
  assert.equal(reopened.switchMode,undefined)
  assert.equal(storage.get('cornShoppingList:' + legacyId).length, 2)
  console.log('WeChat login, profile photo, nickname, ownership, migration, logout and retry passed')
}

test().catch(error => { console.error(error); process.exitCode = 1 })
