const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const path = require('node:path')
const read = file => fs.readFileSync(path.resolve(__dirname, '..', file), 'utf8')

async function run() {
  const api = require('node:module').createRequire(path.resolve(__dirname, '../cloudfunctions/menuApi/index.js'))
  const { Jimp, JimpMime } = api('jimp')
  const raw = new Jimp({ width: 220, height: 300, color: 0xffffffff })
  for (let y = 30; y < 270; y++) {
    for (let x = 50; x < 170; x++) raw.setPixelColor(0x18181aff, x, y)
  }
  const jpeg = await raw.getBuffer(JimpMime.jpeg)
  const cloud = {
    init() {}, database: () => ({collection: () => ({})}),
    getTempFileURL: async () => ({fileList:[{tempFileURL:'https://example.invalid/image'}]})
  }
  const backend = vm.createContext({console, Buffer, exports:{}, process:{env:{VISION_API_KEY:'mock'}},
    require: name => name === 'wx-server-sdk' ? cloud : api(name)})
  vm.runInContext(read('cloudfunctions/menuApi/index.js'), backend)
  const object = await backend.cutOutSubject(jpeg, true)
  assert.ok(object.bitmap.width >= 118 && object.bitmap.width < 150)
  assert.ok(object.bitmap.height >= 238 && object.bitmap.height < 270)
  assert.equal(object.getPixelColor(60,120) & 255, 255)
  const response = data => ({choices:[{message:{content:JSON.stringify(data)}}]})
  const phone = {name:'手机',category:5}
  let downloads = 0, cuts = 0, uploads = 0
  backend.downloadImageAsBuffer = async () => { downloads++; return jpeg }
  backend.callVisionWithFallback = async () => response(phone)
  backend.callMenuVisionWithFallback = async () => response({products:[{name:'冰美式',category:0}]})
  backend.cutOutSubject = async () => { cuts++; throw Error('unexpected') }
  const saved = []
  const original = 'cloud://test/product-images/phone.jpg'
  const cutout = 'cloud://test/smart-covers/phone.png'
  const page = vm.createContext({...require('vue'), onShow(){}, setTimeout, clearTimeout,
    choosePhotos: async () => ['local.jpg'],
    uploadProductImage: async () => {uploads++; return original},
    recognizeProductImage: backend.recognizeProductImage,
    recognizeMenuImages: backend.recognizeMenuImages,
    createSmartCover: async id => {assert.equal(id, original); cuts++; return {fileID:cutout}},
    addProducts: async rows => { saved.push(...rows); return rows },
    addProduct: async p => { saved.push(p); return p },
    updateProduct: async p => { saved.push(p); return p },
    getErrorMessage: e => {throw e},
    uni:{hideKeyboard(){},showLoading(){},hideLoading(){},showToast(){},showModal(o){o.success?.({confirm:true})}}
  })
  const script = read('src/pages/library/library.vue').split('<script setup>')[1].split('</script>')[0]
  vm.runInContext(script.replace(/^import [\s\S]*? from ['"][^'"]+['"]\s*$/gm,''),page)
  const value = name => vm.runInContext(name+'.value',page)
  page.openAddModal()
  await page.chooseAndRecognizeAny(false)
  assert.equal(value('addName'),'手机')
  assert.equal(value('addCategory'),5)
  assert.equal(value('addImageUrl'),'')
  assert.equal(cuts,0)
  await page.selectCover('original')
  assert.equal(value('addImageUrl'),original)
  await page.selectCover('cutout')
  await page.selectCover('auto')
  await page.selectCover('cutout')
  await page.saveGoods()
  assert.equal(saved[0].imageUrl,cutout)
  assert.equal(uploads,1)
  assert.equal(cuts,1)
  page.openEditModal(saved[0])
  await page.selectCover('auto')
  await page.saveGoods()
  assert.equal(saved[1].imageUrl,'')
  page.openAddModal()
  await page.chooseAndRecognizeAny(true)
  assert.equal(saved[2].name,'冰美式')
  assert.equal(saved[2].imageUrl,'')
  assert.equal(downloads,1)
  assert.equal(cuts,1)
  page.openEditModal(saved[0])
  await page.chooseProductImage()
  page.createSmartCover = async () => {cuts++;throw Error('offline')}
  await page.selectCover('cutout')
  await page.saveGoods()
  assert.equal(saved[3].imageUrl,original)
  assert.equal(cuts,2)
  assert.equal(uploads,3)
  console.log('PASS dark JPEG, single and menu recognition, explicit cutout, reuse, edit and failure recovery')
}
run().catch(e=>{console.error(e);process.exitCode=1})
