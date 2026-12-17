const assert = require('node:assert/strict')
const { shoppingList } = require('../cloudfunctions/menuApi/shoppingList')
const { createHash } = require('node:crypto')
const docs = new Map()
const db = {
  collection: () => ({ doc: id => ({
    get: async () => ({ data: structuredClone(docs.get(id) || null) }),
    set: async ({ data }) => docs.set(id, structuredClone({ ...data, _id: id })),
    remove: async () => docs.delete(id)
  }) }),
  runTransaction: fn => fn(db)
}
const deleted = []
const cloud = {
  deleteFile: async ({ fileList }) => deleted.push(...fileList),
  getTempFileURL: async ({fileList}) => ({ fileList: fileList.map(fileID => ({fileID, tempFileURL: 'mock-' + fileID})) })
}
const call = (user, operation = 'get', listKey, payload = {}) => shoppingList(db, cloud, user, { operation, listKey, ...payload })
const member = user => 'm_' + createHash('sha256').update(user).digest('hex').slice(0, 32)
async function main() {
  const home = await call('a', 'create')
  const original = docs.get(member('a')).roomId
  delete docs.get(member('a')).teams
  delete docs.get(original).teamName
  docs.get(original).items = [{ id: 'old-purchase-123', status: 'done', name: '草莓', sticker: 'home.png', updatedAt: Date.now() }]
  const legacy = await call('a')
  assert.equal(legacy.teams[0].name, '家庭')
  assert.equal(legacy.items[0].kind, 'buy')
  assert.equal(legacy.listKey, home.listKey)
  await assert.rejects(call('a', 'create', undefined, {teamName: '  '}), {code: 'shopping-invalid-team'})
  const trip = await call('a', 'create', home.listKey, {teamName: ' 周六去海边 '})
  const key = trip.listKey
  assert.equal(trip.teamName, '周六去海边')
  assert.equal(trip.teams.length, 2)
  assert.equal(trip.items.length, 0)
  const b = await call('b', 'create', undefined, { teamName: '不公开的读书会' })
  await call('b', 'join', b.listKey, { code: trip.inviteCode })
  await assert.rejects(call('b', 'join', key, { code: trip.inviteCode }), {code: 'shopping-already-joined'})
  await assert.rejects(call('c', 'get', key), {code: 'shopping-team-missing'})
  await assert.rejects(call('b', 'switch', home.listKey), {code: 'shopping-team-missing'})
  await assert.rejects(call('b', 'renameTeam', key, { teamName: '随便改' }), {code: 'shopping-not-owner'})
  await call('b', 'switch', b.listKey)
  const renamed = await call('a', 'renameTeam', key, {teamName: '晚风音乐节'})
  assert.equal(renamed.teamName, '晚风音乐节')
  assert.equal(renamed.inviteCode, trip.inviteCode)
  assert.ok(!JSON.stringify(renamed).includes('读书会'))
  const inactive = await call('b')
  assert.equal(inactive.listKey, b.listKey)
  assert.equal(inactive.teams[1].name, '晚风音乐节')
  const itemId = 'test-trip-gear-1'
  const item = { name: '野餐垫', kind: 'need', note: '两米宽', addedBy: '伪造' }
  await assert.rejects(call('a', 'add', null, {itemId, item}), {code: 'shopping-team-required'})
  await call('a', 'add', key, {itemId, item})
  const moved = await call('b', 'move', key, {itemId, kind: 'bring'})
  assert.equal(moved.items.length, 1)
  assert.equal(moved.items[0].kind, 'bring')
  assert.equal(moved.items[0].note, item.note)
  assert.equal(moved.items[0].addedBy, trip.myName)
  await call('b', 'claim', key, { itemId })
  await assert.rejects(call('a', 'move', key, {itemId, kind: 'buy'}), {code: 'shopping-claimed'})
  const done = await call('b', 'status', key, {itemId, status: 'done'})
  assert.equal(done.items[0].buyerName, done.myName)
  assert.equal(done.items[0].kind, 'bring')
  assert.equal((await call('b')).items.length, 0)
  const homeAgain = await call('a', 'switch', home.listKey, {withStickers:true})
  assert.equal(homeAgain.items.length, 1)
  assert.equal(homeAgain.gallery[0].imageUrl, 'mock-home.png')
  assert.deepEqual(deleted, [])
  assert.equal((await call('b', 'leave', key)).listKey, b.listKey)
  await assert.rejects(call('b', 'add', key, { item, itemId }), {code: 'shopping-team-missing'})
  const left = await call('a', 'leave', key)
  assert.equal(left.listKey, home.listKey)
  assert.equal(left.teams.length, 1)
  assert.equal(left.items[0].name, '草莓')
  console.log('PASS legacy migration, custom create/join/rename, switch, scoped writes, claim, move and leave')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
