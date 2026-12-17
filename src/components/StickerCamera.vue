<template>
  <view class="shade" @tap="close" @touchmove.stop.prevent>
    <view class="card" @tap.stop>
      <view class="title">拍张照片留念</view>
      <view class="hint">照片会保留背景，请留意画面中的个人信息。</view>
      <view class="audience">{{ item.local ? '照片仅保存在本机。' : item.personal ? '照片上传到个人记录，仅自己可见。' : '照片上传后，当前团队成员都能看到。' }}</view>
      <view class="choices">
        <button class="action" :disabled="busy" @tap="pick('camera')">拍照</button>
        <button :disabled="busy" class="action album" @tap="pick('album')">从相册选择</button>
      </view>
      <button class="action cancel" @tap="close">取消</button>
    </view>
  </view>
</template>

<script setup>
import { ref, onUnmounted } from 'vue'
import { getSession } from '../utils/auth'
import { choosePhotos } from '../utils/photos'
import { captureSticker } from '../utils/menuApi'

const props = defineProps({ item:Object })
const emit = defineEmits(['close'])
const busy = ref(false)
const user = getSession()
let active = true
onUnmounted(() => { active = false })
function close() { active = false; emit('close') }
async function pick(source) {
  if (busy.value || !active) return
  busy.value = true
  const [path] = await choosePhotos(source)
  busy.value = false
  if (!path || !active || !user || user !== getSession()) return
  captureSticker(props.item, path)
  close()
}
</script>

<style scoped>
.shade { position:fixed; inset:0; z-index:1800; display:flex; align-items:flex-end; background:rgba(35,32,24,.4); }
.card { box-sizing:border-box; width:100%; padding:40rpx 36rpx calc(20rpx + env(safe-area-inset-bottom)); background:#fff; border-radius:40rpx 40rpx 0 0; }
.title { font-size:36rpx; color:#22211c; font-weight:750; }
.hint,.audience { margin-top:14rpx; line-height:1.6; font-size:26rpx; color:#706d65; }
.audience { color:#895205; }
.choices { display:flex; gap:20rpx; margin-top:32rpx; }
.action { flex:1; background:#72840c; color:white; font-weight:650; font-size:28rpx; line-height:88rpx; border-radius:24rpx; }
.action::after { border:none; }
.album { color:#805109; background:#fff3d9; }
.cancel { margin-top:10rpx; background:none; color:#66645d; font-weight:500; }
</style>
