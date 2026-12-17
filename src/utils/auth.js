import { isCloudReady } from '../config/cloud'
import { resetStickerPaths } from './stickers'
import { resetReads } from './reads'

const RESUME_KEY = 'cornWechatAutoLogin'
const LEGACY_KEY = 'cornMenuSession'
let session = null
let pendingLogin = null
let generation = 0

// A saved preference can trigger verification, but cannot establish an identity.
export function shouldResumeLogin() {
  return uni.getStorageSync(RESUME_KEY) === true
}

function previousAccount() {
  const old = uni.getStorageSync(LEGACY_KEY)
  if (old?.userId) return old
  const users = uni.getStorageSync('registeredUsers')
  if (!Array.isArray(users)) return null
  const remembered = uni.getStorageSync('cornMenuRememberedAccount')?.account
  return users.find(user => user.account === remembered) || (users.length === 1 ? users[0] : null)
}

function carryOverList(from, to) {
  const targetKey = 'cornShoppingList:' + to
  const marker = targetKey + ':imported:' + from
  if (uni.getStorageSync(marker)) return
  for (const suffix of ['', ':preferences']) {
    const previous = uni.getStorageSync('cornShoppingList:' + from + suffix)
    if (!Array.isArray(previous) || !previous.length) continue
    const current = uni.getStorageSync(targetKey + suffix) || []
    const ids = new Set(current.map(item => item.id))
    const extra = previous.filter(item => item.id && !ids.has(item.id))
    if (extra.length) uni.setStorageSync(targetKey + suffix, [...current, ...extra])
  }
  uni.setStorageSync(marker, true)
}

async function verifyWechat(version) {
  if (!isCloudReady()) throw new Error('请在微信小程序中登录')
  const previous = previousAccount()
  const legacyId = previous?.userId && !uni.getStorageSync('cornLegacyImported:' + previous.userId) ? previous.userId : ''
  const response = await wx.cloud.callFunction({
    name: 'menuApi',
    data: { action: 'wechatLogin', legacyId, preload: 'planner' }
  })
  const result = response?.result
  const profile = result?.data
  if (version !== generation) throw new Error('已取消登录')
  if (!result?.ok || !/^wx-[a-f0-9]{32}$/.test(profile?.userId || '')) {
    if (result?.code === 'unknown-action') throw new Error('登录服务正在更新，请稍后重试')
    throw new Error('未能确认微信身份，请重新登录')
  }

  const verified = legacyId && profile.legacyId === legacyId
  const aliasKey = 'cornDisplayName:' + profile.userId
  if (verified) {
    carryOverList(legacyId, profile.userId)
    uni.setStorageSync('cornLegacyImported:' + legacyId, true)
    if (previous.account && !uni.getStorageSync(aliasKey)) uni.setStorageSync(aliasKey, previous.account)
  }
  const saved = profile.initial?.profile
  const next = {
    userId: profile.userId,
    account: saved?.nickname || uni.getStorageSync(aliasKey) || '微信用户',
    avatar: saved?.avatar || '',
    hasProfile: !!saved
  }
  uni.setStorageSync(RESUME_KEY, true)
  resetReads(profile.initial)
  session = next
  return session
}

export function loginWithWechat() {
  if (!pendingLogin) {
    const version = generation
    pendingLogin = verifyWechat(version).finally(() => {
      if (generation === version) pendingLogin = null
    })
  }
  return pendingLogin
}

export function getSession() {
  return session
}

export function logout() {
  resetReads()
  resetStickerPaths()
  generation++
  pendingLogin = null
  session = null
  uni.removeStorageSync(RESUME_KEY)
}

export function getEntryPage() {
  return '/pages/home/home'
}
