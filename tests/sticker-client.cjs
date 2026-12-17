const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')

const storage = new Map()
const root = path.resolve(__dirname, '..')
let upload
let removed
let write
const messages = []
const ctx = vm.createContext({
  getSession: () => ({ userId: 'local-user' }),
  uni: {
    showToast({ title }) { messages.push(title) },
    getStorageSync: key => structuredClone(storage.get(key)),
    setStorageSync: (key, val) => storage.set(key, structuredClone(val))
  },
  wx: {
    env: { USER_DATA_PATH: 'test://local' },
    getFileSystemManager: () => ({ unlink({filePath}) { removed=filePath }, copyFile(options) { write = options; options.srcPath === "fail.jpg" ? options.fail(new Error("full")) : options.success() } }),
    cloud: { uploadFile: async request => { upload = request; return { fileID: 'cloud://test/' + request.cloudPath } } }
  }
})
for (const file of ['stickers', 'menuApi']) {
  const source = fs.readFileSync(path.join(root, 'src/utils/' + file + '.js'), 'utf8')
  vm.runInContext(source.replace(/^import .*$/gm, '').replace(/^export /gm, ''), ctx)
}

async function main() {
  const icons = { 帐篷: 'tent', 野餐垫: 'mat', 充电宝: 'powerbank', 手机充电器: 'charger', 护照: 'passport', 纸杯: 'cup', 鸡蛋一盒: 'eggs', 纯牛奶: 'milk', 奶茶: 'boba', 抽纸: 'tissue', 洗衣液: 'laundry', 其他: 'bag', 草莓蛋糕: 'cake', 阳光玫瑰: 'grapes' }
  for (const [name, slug] of Object.entries(icons)) assert.equal(ctx.defaultSticker(name), '/static/stickers/' + slug + '.png')
  for (const [name, slug] of Object.entries({苹果手机:'phone', 'iPhone 16':'phone', 草莓:'strawberry', 冰美式:'americano', 耳机:'headphones'})) {
    const file = ctx.defaultSticker(name)
    assert.equal(file, '/static/miniatures/' + slug + '.png')
    assert.ok(fs.existsSync(path.join(root, 'src', file)))
  }
  assert.equal(ctx.defaultSticker('入耳式耳机'), '/static/stickers/earbuds.png')
  const identifiers = vm.runInContext("matches.map(([slug]) => slug).concat('bag')", ctx)
  assert.equal(new Set(identifiers).size, 100)
  for (const slug of identifiers) assert.ok(fs.existsSync(path.join(root, 'src/static/stickers', slug + '.png')))
  const itemId = 'local-purchase-1'
  const { items } = ctx.localShoppingList('surprise', { itemId, item: { name: '鸡蛋一盒', recipient: '小玉' } })
  const purchase = { ...items[0], local: true }
  assert.equal(purchase.status, 'done')
  await ctx.captureSticker(purchase, '')
  assert.equal(upload, undefined)
  assert.equal(ctx.localShoppingList().gallery.length, 0)
  ctx.getShoppingList = async () => { throw new Error('offline') }
  await ctx.captureSticker(purchase, 'fail.jpg')
  assert.equal(ctx.localShoppingList().items[0].status, 'done')
  assert.equal(ctx.localShoppingList().gallery.length, 0)
  assert.match(messages.at(-1), /重试/)
  await ctx.captureSticker(purchase, 'sample.jpg')
  assert.equal(upload, undefined)
  assert.equal(write.srcPath, 'sample.jpg')
  assert.match(write.destPath, /\.jpg$/)
  const savedPhoto = write.destPath
  let attached
  ctx.getShoppingList = async (op, request) => {
    if (op === 'stickerFolder') return 'a'.repeat(32)
    attached = {op, request}
  }
  await ctx.captureSticker({...purchase, local:false, listKey:'team'}, 'shared.jpg')
  assert.ok(upload.cloudPath.startsWith('sticker-inputs/'))
  assert.equal(upload.filePath, 'shared.jpg')
  assert.equal(attached.op, 'purchasePhoto')
  assert.equal(attached.request.updatedAt, purchase.updatedAt)
  assert.equal(attached.request.fileID, 'cloud://test/' + upload.cloudPath)
  const saved = ctx.localShoppingList()
  assert.equal(saved.gallery.length, 1)
  const match = ctx.stickerIndex(saved.gallery)
  assert.equal(match({ name: '鸡蛋' }), savedPhoto)
  assert.equal(match({ name: '鸡蛋', brand: '另一种' }), ctx.defaultSticker('鸡蛋'))
  assert.equal(match({ name: '鸡蛋', status: 'done', id: 'older' }), ctx.defaultSticker('鸡蛋'))
  const bag = { itemId: 'local-backpack', item: { name: '背包', kind: 'need' } }
  const first = ctx.localShoppingList('add', bag)
  assert.equal(first.items[0].kind, 'need')
  const moved = ctx.localShoppingList('move', { itemId: bag.itemId, kind: 'bring' })
  assert.equal(moved.items.length, first.items.length)
  assert.equal(moved.items[0].kind, 'bring')
  const done = ctx.localShoppingList('status', { itemId: bag.itemId, status: 'done' })
  assert.equal(done.items[0].kind, 'bring')
  assert.equal(done.items[0].status, 'done')
  assert.equal(done.gallery.length, 1)
  const picture = {...saved.gallery[0],local:true}
  await ctx.deletePurchasePhoto(picture)
  assert.equal(removed, savedPhoto)
  assert.equal(ctx.localShoppingList().gallery.length,0)
  assert.equal(ctx.localShoppingList().items.find(x=>x.id===itemId).status,'done')
  await ctx.captureSticker(purchase, 'again.jpg')
  await assert.rejects(ctx.deletePurchasePhoto(picture))
  assert.equal(ctx.localShoppingList().gallery.length,1)
  console.log('PASS all 100 assets, matching, optional capture, failure recovery, local storage and reuse')
}
main().catch(error => { console.error(error); process.exitCode = 1 })
