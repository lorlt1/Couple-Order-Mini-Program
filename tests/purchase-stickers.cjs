const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const source = path.resolve(__dirname, '../cloudfunctions/menuApi/index.js')
const apiRequire = require('node:module').createRequire(source)
const { Jimp, JimpMime } = apiRequire('jimp')
const { shoppingList } = apiRequire('./shoppingList')

const docs = new Map()
const files = new Map()
const db = {
  collection: () => ({ doc: id => ({
    get: async () => ({ data: structuredClone(docs.get(id) || null) }),
    set: async ({ data }) => docs.set(id, structuredClone({ ...data, _id: id })),
    remove: async () => docs.delete(id)
  }) }),
  runTransaction: fn => fn(db)
}
let next = 0
const cloud = {
  init() {},
  database: () => db,
  downloadFile: async ({ fileID }) => ({ fileContent: files.get(fileID) }),
  deleteFile: async ({ fileList }) => fileList.forEach(id => files.delete(id)),
  uploadFile: async ({ cloudPath, fileContent }) => {
    const fileID = 'cloud://test/' + cloudPath
    files.set(fileID, fileContent)
    return { fileID }
  },
  getTempFileURL: async ({ fileList }) => ({
    fileList: fileList.map(fileID => ({ fileID, tempFileURL: 'https://example.invalid/' + fileID.split('/').pop() }))
  })
}
const run = (user, operation, payload = {}) =>
  shoppingList(db, cloud, user, { operation, ...payload })

async function main() {
  const owner = await run('a', 'create')
  const member = await run('b', 'join', { code: owner.inviteCode })
  const itemId = 'surprise-12345678'
  const surprise = { itemId, item: { name: '小蛋糕', recipient: '小玉', sticker: 'forged' } }
  const list = await run('a', 'surprise', surprise)
  await run('a', 'surprise', surprise)
  assert.equal((await run('b', 'get')).items.length, 1)
  const [purchase] = list.items
  assert.equal(purchase.buyerName, owner.myName)
  assert.equal(purchase.hasSticker, false)
  assert.equal(purchase.status, 'done')
  assert.equal(purchase.surprise, true)
  const input = await Jimp.read(path.resolve(__dirname, '../src/static/stickers/cake.png'))
  const png = await input.getBuffer(JimpMime.png)
  function photo() {
    const fileID = 'cloud://test/sticker-inputs/' + member.photoFolder + '/' + ++next + '.png'
    files.set(fileID, png)
    return { fileID, itemId, listKey: list.listKey, updatedAt: purchase.updatedAt }
  }
  const request = photo()
  await assert.rejects(run('a', 'purchasePhoto', request), { code: 'shopping-invalid-photo' })
  assert.ok(files.has(request.fileID))
  await run('b', 'purchasePhoto', request)
  assert.ok(!files.has(request.fileID))
  const household = await run('a', 'get', { withStickers: true })
  assert.equal(household.gallery[0].canDelete, false)
  const mine = await run('b', 'get', { withStickers: true })
  assert.equal(mine.gallery[0].canDelete, true)
  const deletion = { itemId, updatedAt: purchase.updatedAt, listKey: list.listKey, photoKey: mine.gallery[0].photoKey }
  await assert.rejects(run('a','deletePurchasePhoto', deletion), { code:'permission-denied' })
  await run('b','deletePurchasePhoto', deletion)
  assert.equal(files.size, 0)
  const after = await run('b','get',{withStickers:true})
  assert.equal(after.gallery.length,0)
  assert.equal(after.items[0].status,'done')
  assert.equal(after.items[0].hasSticker,false)
  await run('b','purchasePhoto',photo())
  await assert.rejects(run('b','deletePurchasePhoto',deletion),{code:'shopping-stale-purchase'})
  assert.equal(household.gallery[0].id, itemId)
  assert.equal(household.items[0].updatedAt, purchase.updatedAt)
  assert.equal(household.items[0].buyerName, owner.myName)
  assert.ok(!JSON.stringify(household).includes('cloud://'))
  assert.equal(await run('stranger', 'get', { withStickers: true }), null)
  await assert.rejects(run('b', 'purchasePhoto', photo()), { code: 'shopping-has-sticker' })
  assert.deepEqual([...files.values()][0], png)
  assert.match([...files.keys()][0], /\.png$/)
  await run('a', 'status', { itemId, status: 'pending' })
  const again = await run('a', 'status', { itemId, status: 'done' })
  const requestJpeg = { ...photo(), updatedAt: again.items[0].updatedAt }
  const jpeg = await input.getBuffer(JimpMime.jpeg)
  files.set(requestJpeg.fileID, jpeg)
  await run('b', 'purchasePhoto', requestJpeg)
  assert.deepEqual([...files.values()][0], jpeg)
  assert.match([...files.keys()][0], /\.jpg$/)
  console.log('PASS unchanged JPEG and PNG bytes, input cleanup, auth, idempotency')
  await run('a', 'status', { itemId, status: 'pending' })
  assert.equal(files.size, 0)
  await assert.rejects(run('b', 'purchasePhoto', photo()), { code: 'shopping-stale-purchase' })
  const bought = await run('b', 'status', { itemId, status: 'done' })
  assert.equal(bought.items[0].hasSticker, false)
  const race = { ...photo(), updatedAt: bought.items[0].updatedAt }
  const upload = cloud.uploadFile
  cloud.uploadFile = async options => {
    await run('a', 'status', { itemId, status: 'pending' })
    return upload(options)
  }
  await assert.rejects(run('b', 'purchasePhoto', race), { code: 'shopping-stale-purchase' })
  cloud.uploadFile = upload
  assert.equal(files.size, 0)
  assert.equal((await run('b', 'get')).items[0].status, 'pending')
  const archived = await run('a', 'status', { itemId, status: 'done' })
  for (let i = 0; i < 35; i++) await run('a', 'surprise', { ...surprise, itemId: itemId + i })
  await run('b', 'purchasePhoto', { ...photo(), updatedAt: archived.items[0].updatedAt })
  const history = await run('a', 'get', { withStickers: true, includeHistory: true })
  assert.equal(history.gallery[0].id, itemId)
  assert.equal(history.archivedPurchases.find(x => x.id === itemId).recipient, '小玉')
  assert.ok(!JSON.stringify(history).includes('cloud://'))
  console.log('PASS undo during processing and photo attachment after archival')

  const personal = (operation, data={}) => shoppingList(db, cloud, 'b', {operation,...data},true)
  await personal('add',{itemId,item:{name:'工牌',kind:'bring'}})
  const done = await personal('status',{itemId,status:'done'})
  const listKey = done.listKey
  const updatedAt = done.items[0].updatedAt
  // The records page used to drop updatedAt when assigning createdAt.
  await assert.rejects(personal('purchasePhoto',{...photo(),listKey,updatedAt:undefined}),{code:'shopping-stale-purchase'})
  assert.equal(await personal('purchasePhoto',{...photo(),listKey,updatedAt}),true)
  const attached = await personal('get',{withStickers:true})
  assert.equal(attached.gallery[0].id,itemId)
  assert.equal(attached.gallery[0].name,'工牌')
  assert.equal(attached.items[0].updatedAt,updatedAt)
  assert.ok(attached.gallery[0].imageUrl)
  assert.equal((await run('b','get',{withStickers:true})).gallery[0].name,'小蛋糕')
  await personal('deletePurchasePhoto',{itemId,listKey,updatedAt,photoKey:attached.gallery[0].photoKey})
  const cleared = await personal('get',{withStickers:true})
  assert.equal(cleared.items[0].status,'done')
  assert.equal(cleared.gallery.length,0)
  const old = history.archivedPurchases.find(x => x.id === itemId)
  await run('b','deletePurchasePhoto',{itemId,listKey:history.listKey,updatedAt:old.updatedAt,photoKey:history.gallery[0].photoKey})
  const team = await run('b','get',{withStickers:true,includeHistory:true})
  assert.equal(team.gallery.length,0)
  assert.equal(team.archivedPurchases.find(x=>x.id===itemId).hasSticker,false)
  assert.equal(files.size,0)
  console.log('PASS photo delete, author only, stale requests, retake, archived and private records')
  console.log('PASS private record photo, missing timestamp rejection, saved sticker and team isolation')
}
main().catch(err => { console.error(err); process.exitCode = 1 })
