import { isCloudReady } from '../config/cloud'
import { getSession } from './auth'
import { cacheRead, forget, forgetTeams, peekRead, readOnce } from './reads'

const PRODUCT_STORAGE_KEY = 'cornMenuProducts'
const ORDER_STORAGE_KEY = 'cornMenuOrders'

function currentUserId() {
  const session = getSession()
  return session?.userId || session?.account || ''
}

function ensureUserId() {
  const userId = currentUserId()
  if (!userId) {
    const error = new Error('登录状态已失效，请重新登录')
    error.code = 'invalid-session'
    throw error
  }
  return userId
}

async function callCloud(action, payload = {}) {
  if (!isCloudReady()) {
    throw new Error('cloud-not-configured')
  }

  const session = getSession()
  let result
  try {
    const response = await wx.cloud.callFunction({
      name: 'menuApi',
      data: {
        action,
        ...payload
      }
    })
    result = response.result
  } catch (error) {
    const wrapped = new Error(error?.errMsg || error?.message || 'cloud-function-failed')
    wrapped.code = 'cloud-function-failed'
    throw wrapped
  }

  if (getSession() !== session) throw Object.assign(new Error('登录状态已变化'), { code: 'invalid-session' })
  if (!result || result.ok === false) {
    const error = new Error(result?.message || 'cloud-call-failed')
    error.code = result?.code || result?.message || 'cloud-call-failed'
    throw error
  }

  return result.data
}

export async function saveWechatProfile(nickname, avatar) {
  const user = getSession()
  const saved = await callCloud('saveWechatProfile', {nickname, ...(avatar === undefined ? {} : {avatar})})
  if (!user || user !== getSession()) throw new Error('登录状态已变化')
  Object.assign(user, { account:saved.nickname, avatar:saved.avatar, hasProfile:true })
  try { uni.setStorageSync('cornDisplayName:' + user.userId, user.account) } catch {}
}

export function getErrorMessage(error, fallback = '操作失败') {
  const message = error?.message || ''
  if (error?.code === 'vision-request-failed' && message) {
    return message
  }
  const map = {
    'invalid-image': '图片无效，请重新选择',
    'cover-decode-failed': '图片无法解码，换用 JPG 或 PNG 可重试',
    'cover-no-subject': '未能提取商品主体',
    'cover-upload-failed': '抠图结果上传失败',
    'vision-not-configured': '识图服务未配置 API Key',
    'vision-empty-result': '没有识别到商品信息',
    'vision-invalid-result': '识图结果格式异常',
    'vision-request-failed': '识图服务调用失败',
    'cloud-not-configured': '云环境未配置',
    'cloud-call-failed': '云函数没有返回结果',
    'cloud-function-failed': '云函数调用失败',
    'permission-denied': '权限不足',
    'product-not-found': '商品不存在或已删除',
    'order-not-found': '订单不存在或已删除',
    'invalid-product-id': '商品 ID 无效',
    'invalid-order-id': '订单 ID 无效',
    'invalid-session': '登录状态已失效，请重新登录',
    'notify-template-not-configured': '请先配置订单通知模板 ID',
    'order-finished': '订单已完成，不能取消',
    'network request failed': '网络异常，请稍后重试'
  }
  return map[error?.code] || map[message] || message || fallback
}

async function uploadCloudFile(tempFilePath, folder) {
  if (!isCloudReady()) {
    return tempFilePath
  }

  const ext = String(tempFilePath || '').split('.').pop() || 'jpg'
  const cloudPath = `${folder}/${currentUserId()}/${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
  const result = await wx.cloud.uploadFile({
    cloudPath,
    filePath: tempFilePath
  })
  return result.fileID
}

export async function uploadProductImage(tempFilePath) {
  return uploadCloudFile(tempFilePath, 'product-images')
}

export function getOverview(fresh = false) {
  if (fresh) forget('overview')
  return readOnce('overview', () => callCloud('shoppingList', { operation: 'overview' }))
}

let privateWrites = 0
let privateEpoch = 0
export async function personalList(operation = 'get', payload = {}, fresh = false) {
  const load = () => callCloud('personalList', { ...payload, operation, withStickers: true, includeHistory: true })
  if (fresh) forget('personal')
  if (operation === 'get') return readOnce('personal', load)
  // A successful write returns the same snapshot as a full private read.
  if (operation === 'photo') return load()
  const token = ++privateEpoch
  const single = privateWrites++ === 0
  forget('personal')
  let data
  try { data = await load(); return data } finally {
    privateWrites--
    forget('personal')
    if (single && token === privateEpoch && data?.personal && data.items && !data.galleryUnavailable) cacheRead('personal',data)
  }
}

export async function getShoppingList(operation = 'get', payload = {}, fresh = false) {
  try {
    const load = () => callCloud('shoppingList', { ...payload, operation })
    if (operation === 'get') {
      const full = Boolean(payload.withStickers || payload.includeHistory)
      const key = full ? 'gallery' : 'team'
      const prefix = payload.listKey ? 'room:' + payload.listKey + ':' : ''
      if (fresh) forget(prefix+'team', prefix+'gallery')
      return await readOnce(prefix + key, () => callCloud('shoppingList', {
        operation, listKey: payload.listKey, withStickers: full, includeHistory: full
      }))
    }
    if (operation === 'photo' || operation === 'stickerFolder') return await load()
    try {
      return await load()
    } finally {
      forgetTeams()
    }
  } catch (error) {
    if (error.code === 'unknown-action' || /Unknown action: shoppingList/i.test(error.message)) {
      throw Object.assign(new Error('共享功能正在更新'), { code: 'shopping-not-ready' })
    }
    throw error
  }
}

export function localShoppingList(operation = 'get', payload = {}) {
  const key = `cornShoppingList:${ensureUserId()}`
  const items = uni.getStorageSync(key) || []
  const preferenceKey = `${key}:preferences`
  const preferences = uni.getStorageSync(preferenceKey) || []
  if (operation === 'get') return localSnapshot(items, preferences)
  if (operation === 'savePreference' || operation === 'removePreference') {
    const { preferenceId, item } = payload
    const index = preferences.findIndex(entry => entry.id === preferenceId)
    if (index >= 0) preferences.splice(index, 1)
    if (operation === 'savePreference') {
      if (preferences.length >= 50) throw new Error('请先整理已有的 50 条偏好')
      preferences.unshift({ ...item, id: preferenceId })
    }
    uni.setStorageSync(preferenceKey, preferences)
    return localSnapshot(items, preferences)
  }
  const { itemId, item, status, broughtBack } = payload
  const index = items.findIndex(entry => entry.id === itemId)
  const previousSticker = items[index]?.sticker
  if (operation === 'add' || operation === 'surprise') {
    if (index < 0) {
      const completed = operation === 'surprise'
      const kind = !completed && ['need', 'bring'].includes(item.kind) ? item.kind : 'buy'
      items.unshift({ ...item, kind, addedBy: '我', id: itemId, store: kind === 'buy' ? item.store || '' : '', status: completed ? 'done' : 'pending',
        ...(completed ? { surprise: true, broughtBack: true, buyerName: '我', updatedAt: Date.now() } : {}) })
    }
  } else {
    if (index < 0) throw new Error('这件商品已被移除')
    if (operation === 'deletePurchasePhoto') {
      if (items[index].status !== 'done' || items[index].updatedAt !== payload.updatedAt ||
          !previousSticker || previousSticker !== payload.path) throw new Error('照片已变化，请刷新后重试')
      delete items[index].sticker
    }
    if (operation === 'sticker') {
      if (items[index].status !== 'done' || items[index].updatedAt !== payload.updatedAt || previousSticker) {
        throw new Error('购买记录已变化，请刷新后重试')
      }
      items[index].sticker = payload.path
    }
    if (operation === 'move') {
      if (items[index].status !== 'pending' || !['buy', 'need', 'bring'].includes(payload.kind)) throw new Error('这条待办已经变化')
      Object.assign(items[index], { kind: payload.kind, store: '' })
    }
    if (operation === 'edit') Object.assign(items[index], item, { kind: items[index].kind || 'buy' })
    if (operation === 'remove') items.splice(index, 1)
    if (operation === 'claim' || operation === 'release') {
      if (items[index].status !== 'pending') throw new Error('商品已不在待买清单中')
      items[index].claim = operation === 'claim' ? 'mine' : ''
    }
    if (operation === 'status') {
      if (items[index].status !== status) {
        if (payload.undoAt && (items[index].updatedAt !== payload.undoAt || items[index].sticker)) throw new Error('完成记录已更新')
        Object.assign(items[index], { status, broughtBack, updatedAt: Date.now(), claim: '', buyerName: status === 'done' ? '我' : '' })
        delete items[index].sticker
        delete items[index].surprise
      }
    }
  }
  uni.setStorageSync(key, items)
  if (previousSticker && (operation === 'deletePurchasePhoto' || operation === 'remove' || (operation === 'status' && status !== 'done'))) removeLocalSticker(previousSticker)
  return localSnapshot(items, preferences)
}

function localSnapshot(items, preferences) {
  const gallery = items.filter(item => item.status === 'done' && item.sticker)
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(({ id, name, brand, sticker, updatedAt }) => ({ id, name, brand, imageUrl: sticker, updatedAt }))
  return { local: true, items, preferences, gallery }
}

function removeLocalSticker(path) {
  if (path.startsWith(wx.env.USER_DATA_PATH + '/corn-sticker-')) {
    wx.getFileSystemManager().unlink({ filePath: path, fail: () => {} })
  }
}

export async function uploadShoppingPhoto(tempFilePath, memberFolder, sticker = false) {
  if (!/^[a-f0-9]{32}$/.test(memberFolder)) throw new Error('照片上传目录无效')
  const ext = /\.(png|jpe?g|webp)$/i.exec(tempFilePath)?.[1].toLowerCase() || 'jpg'
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2)}.${ext}`
  const result = await wx.cloud.uploadFile({
    cloudPath: `${sticker ? 'sticker-inputs' : 'shopping-photos'}/${memberFolder}/${filename}`,
    filePath: tempFilePath
  })
  return result.fileID
}

const processing = new Set()
const stickerListeners = new Set()
export function observeStickers(listener, enabled) {
  if (enabled) stickerListeners.add(listener)
  else stickerListeners.delete(listener)
}

export async function deletePurchasePhoto(item) {
  const { id: itemId, updatedAt, listKey, photoKey } = item
  if (item.local) {
    localShoppingList('deletePurchasePhoto', { itemId, updatedAt, path: item.imageUrl })
  } else {
    const result = await (item.personal ? personalList : getShoppingList)('deletePurchasePhoto', { itemId, updatedAt, listKey, photoKey })
    if (result !== true) throw new Error('照片未删除')
  }
}

export async function captureSticker(item, path) {
  if (!path) return
  const { id: itemId, updatedAt, local, listKey, personal } = item
  const user = ensureUserId()
  const task = [user, listKey || 'local', itemId].join('/')
  const toast = title => uni.showToast({ title, icon: 'none' })
  if (processing.has(task)) return toast('这张照片正在保存')
  processing.add(task)
  toast('正在保存照片，可以继续购物')
  let stage = '照片上传失败，请重试'
  try {
    if (local) {
      stage = '本机保存失败，请检查存储空间后重试'
      const ext = /\.(png|jpe?g|webp)$/i.exec(path)?.[1].toLowerCase() || 'jpg'
      const destPath = wx.env.USER_DATA_PATH + '/corn-sticker-' + Date.now() + '-' + Math.random().toString(36).slice(2) + '.' + ext
      await new Promise((success, fail) => wx.getFileSystemManager().copyFile({ srcPath: path, destPath, success, fail }))
      try {
        if (currentUserId() !== user) throw new Error('登录状态已变化')
        localShoppingList('sticker', { itemId, updatedAt, path: destPath })
      } catch (err) {
        removeLocalSticker(destPath)
        throw err
      }
    } else {
      const folder = /^wx-[a-f0-9]{32}$/.test(user) ? user.slice(3) : await getShoppingList('stickerFolder')
      if (currentUserId() !== user) return
      const fileID = await uploadShoppingPhoto(path, folder, true)
      if (currentUserId() !== user) return
      if (!fileID) return toast(stage)
      stage = '照片未保存，请在记录中重试'
      await (personal ? personalList : getShoppingList)('purchasePhoto', { itemId, updatedAt, listKey, fileID })
      if (currentUserId() !== user) return
    }
    toast('照片已收进记录 ♡')
    stickerListeners.forEach(listener => listener())
  } catch (err) {
    if (currentUserId() === user) toast({
      'shopping-stale-purchase':'记录已变化，请刷新后重试',
      'shopping-has-sticker':'这条记录已有照片，请刷新',
      'invalid-image':'请选择 8 MB 以内的照片',
      'cover-decode-failed':'请选择 JPG、PNG 或 WebP 照片'
    }[err.code] || stage)
  } finally {
    processing.delete(task)
  }
}

export const recognizeProductImage = fileID => callCloud('recognizeProductImage', { fileID })

export const createSmartCover = fileID => callCloud('createSmartCover', { fileID, source: 'photo' })
export const recognizeMenuImages = fileIDs => callCloud('recognizeMenuImages', { fileIDs })

function storageKey(kind) {
  return (kind === 'products' ? PRODUCT_STORAGE_KEY : ORDER_STORAGE_KEY) + ':' + ensureUserId()
}

async function listRows(kind) {
  const key = storageKey(kind)
  try {
    return await readOnce(kind, () => callCloud(kind === 'products' ? 'listProducts' : 'listOrders'),
      rows => uni.setStorageSync(key, rows))
  } catch (error) {
    if (error.code === 'invalid-session' || key !== storageKey(kind) || (kind === 'orders' && isCloudReady())) throw error
    return uni.getStorageSync(key) || []
  }
}

export const cachedProducts = () => peekRead('products') || uni.getStorageSync(storageKey('products')) || []
export const listProducts = () => listRows('products')
export const listOrders = () => listRows('orders')

// Update the offline copy after the server accepts a write. A read started
// before this change must not replace the newer copy when it completes.
async function mutate(kind, action, payload, change) {
  const key = storageKey(kind)
  let result
  try {
    if (isCloudReady()) result = await callCloud(action, payload)
  } finally {
    forget(kind)
  }
  const rows = uni.getStorageSync(key) || []
  const next = change(rows, result)
  try { uni.setStorageSync(key, next) } catch (error) {
    if (!isCloudReady()) throw error
    console.warn('本机缓存写入失败')
  }
  return result ?? (payload.orderId && next.find(item => item.id === payload.orderId))
}

async function insertProducts(items, batch) {
  let saved
  const payload = batch ? { products: items } : { product: items[0] }
  await mutate('products', batch ? 'addProducts' : 'addProduct', payload, (rows, result) => {
    saved = result ? (batch ? result : [result]) : items.map((item, i) => ({
      ...item, id: item.id || 'goods-' + (Date.now()+i), userId: ensureUserId(), createdAt: Date.now()
    }))
    const ids = new Set(saved.map(row => row.id))
    return [...saved.slice().reverse(), ...rows.filter(row => !ids.has(row.id))]
  })
  return saved
}

export const addProduct = async item => (await insertProducts([item], false))[0]
export const addProducts = items => insertProducts(items, true)

export async function updateProduct(product) {
  const fallback = { ...product, userId: ensureUserId(), updatedAt: Date.now() }
  return await mutate('products', 'updateProduct', { product }, (rows, saved) =>
    rows.map(item => item.id === product.id ? saved || fallback : item)) || fallback
}

export const deleteProduct = productId => mutate('products', 'deleteProduct', { productId },
  rows => rows.filter(item => item.id !== productId))
