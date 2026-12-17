<template>
  <view class="shade" @tap="close">
    <view class="sheet" @tap.stop>
      <view class="heading">头像与昵称</view>
      <view class="hint">{{ needsPrivacy ? '请先查看微信隐私授权，再选择头像。' : '可以使用微信头像，也可以从相册选一张照片。' }}</view>
      <view class="avatar-row">
        <button v-if="needsPrivacy" class="pick" :disabled="busy" @tap="authorize">
          <image v-if="preview" class="picture" :src="preview" mode="aspectFill"/>
          <text v-else class="plus">＋</text>
          <text>查看授权</text>
        </button>
        <button v-else class="pick" open-type="chooseAvatar" :disabled="busy" @tap="attempted=true" @chooseavatar="choose" @error="avatarFailed">
          <image v-if="preview" class="picture" :src="preview" mode="aspectFill"/>
          <text v-else class="plus">＋</text>
          <text>选微信头像</text>
        </button>
        <button class="album" :disabled="busy" @tap="pickAlbum">从相册选择</button>
      </view>
      <view v-if="attempted" class="hint">若微信未弹出选择框，请尝试从相册选择。仍无法打开时，请联系开发者核对隐私声明。</view>
      <button v-if="preview" class="reset" :disabled="busy" @tap="remove">移除头像</button>
      <form @submit="save">
        <input class="field" type="nickname" name="nickname" :value="nickname" maxlength="32"
          placeholder="使用微信昵称或自己填写" :disabled="busy" @nicknamereview="review"/>
        <view class="hint">保存后随微信账号同步，仅用于个人展示。团队称呼保持不变。</view>
        <view v-if="error" class="warning">{{ error }}</view>
        <view class="actions">
          <button class="later" :disabled="busy" @tap="close">暂不设置</button>
          <button class="save" form-type="submit" :loading="busy" :disabled="busy">保存资料</button>
        </view>
      </form>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { choosePhotos, authorizePhotos, photoFailure } from '../utils/photos'
import { getSession } from '../utils/auth'
import { saveWechatProfile } from '../utils/menuApi'

const emit = defineEmits(['close'])
const user = getSession()
const nickname = user.account === '微信用户' ? '' : user.account
const preview = ref(user.avatar)
const busy = ref(false)
const error = ref('')
const attempted = ref(false)
const needsPrivacy = ref(false)
if (wx.getPrivacySetting && wx.requirePrivacyAuthorize) {
  wx.getPrivacySetting({success: res => { needsPrivacy.value = !!res.needAuthorization }})
}
async function authorize() {
  if (busy.value) return
  busy.value = true
  if (await authorizePhotos('avatar')) needsPrivacy.value = false
  busy.value = false
}
function avatarFailed(e) {
  attempted.value = false
  photoFailure(e.detail, 'avatar')
}
async function pickAlbum() {
  if (busy.value) return
  busy.value = true
  const [path] = await choosePhotos('album')
  busy.value = false
  if (path) selectPicture(path)
}
let changed = false
let rejected = false
function close() { if (!busy.value) emit('close') }
function choose(e) {
  if (!e.detail?.avatarUrl) return avatarFailed(e)
  selectPicture(e.detail.avatarUrl)
}
function selectPicture(path) {
  if (getSession() !== user) return
  needsPrivacy.value = false
  attempted.value = false
  preview.value = path
  changed = true
  error.value = ''
}
function remove() { changed=true; preview.value=''; error.value=''; attempted.value=false }
function review(e) {
  rejected = e.detail?.pass === false || !!e.detail?.timeout
  error.value = rejected ? '请重新选择昵称' : ''
}
async function thumbnail(src) {
  // Crop a square on the device and encode only the thumbnail for the cloud.
  if (wx.createOffscreenCanvas) {
    try {
      const canvas = wx.createOffscreenCanvas({type:'2d',width:160,height:160})
      const ctx = canvas.getContext('2d')
      const img = canvas.createImage()
      await new Promise((resolve,reject) => {
        const timer = setTimeout(reject, 5000)
        img.onload = () => { clearTimeout(timer); resolve() }
        img.onerror = () => { clearTimeout(timer); reject() }
        img.src = src
      })
      const side = Math.min(img.width, img.height)
      ctx.drawImage(img,(img.width-side)/2,(img.height-side)/2,side,side,0,0,160,160)
      const data = canvas.toDataURL('image/jpeg',0.86).split(',')[1]
      if (data && data.length <= 320000 && /^(?:\/9j\/|iVBORw0KGgo)/.test(data)) return data
    } catch { /* Older clients can still compress and read a local image. */ }
  }
  let path = src
  try {
    const result = await wx.compressImage({src,quality:80,compressedWidth:192})
    path = result.tempFilePath || src
  } catch {}
  return new Promise((resolve,reject) => wx.getFileSystemManager().readFile({
    filePath:path, encoding:'base64',
    success:({data}) => data.length <= 320000 ? resolve(data) : reject(new Error('头像过大，请换一张图片')),
    fail:() => reject(new Error('头像读取失败，请重新选择'))
  }))
}
async function save(e) {
  if (busy.value || getSession() !== user) return
  const name = (e.detail.value.nickname || '').trim() || (changed && !nickname ? user.account : '')
  if (rejected || !name) { error.value='请选择或填写昵称'; return }
  busy.value=true
  error.value=''
  try {
    const avatar = changed && preview.value ? await thumbnail(preview.value) : changed ? '' : undefined
    if (getSession() !== user) return
    await saveWechatProfile(name, avatar)
    emit('close')
    uni.showToast({ title:'资料已保存',icon:'success' })
  } catch (err) {
    error.value = err.code === 'unknown-action' ? '资料同步服务还未更新' :
      !err.code || ['profile-invalid','avatar-invalid'].includes(err.code) ? err.message : '资料未保存，请稍后重试'
  } finally { busy.value=false }
}
</script>

<style scoped>
.shade { position:fixed; inset:0; background:rgba(35,32,24,.36); z-index:1500; display:flex; align-items:flex-end; }
.sheet { max-height:85vh; overflow-y:auto; box-sizing:border-box; width:100%; padding:38rpx 38rpx calc(40rpx + env(safe-area-inset-bottom)); background:#fff; border-radius:40rpx 40rpx 0 0; }
.heading { font-weight:800; font-size:34rpx; }
.hint,.warning { margin-top:14rpx; font-size:25rpx; line-height:1.6; color:#726f67; }
.warning { color:#a04420; }
.avatar-row { display:flex; align-items:center; margin:28rpx 0 16rpx; gap:18rpx; }
.pick,.album { padding:0; font-size:26rpx; font-weight:650; border-radius:24rpx; height:106rpx; color:#815008; }
.pick { display:flex; align-items:center; justify-content:center; gap:14rpx; flex:1.35; background:#fff3d6; }
.picture,.plus { width:76rpx; height:76rpx; line-height:76rpx; border-radius:24rpx; font-size:42rpx; background:#fff; }
.album { flex:1; background:#f5f5ef; line-height:106rpx; color:#606715; }
.reset { font-size:24rpx; color:#905300; background:none; }
.album::after,.pick::after,.reset::after,.save::after,.later::after { border:none; }
.field { background:#f5f5f3; padding:0 24rpx; height:88rpx; border-radius:22rpx; margin-top:24rpx; font-size:29rpx; }
.actions { margin-top:30rpx; display:flex; gap:20rpx; }
.save,.later { flex:1; font-weight:700; border-radius:24rpx; line-height:85rpx; font-size:28rpx; }
.save { background:#829511; color:white; }
.later { color:#70552c; background:#f7f4eb; }
</style>
