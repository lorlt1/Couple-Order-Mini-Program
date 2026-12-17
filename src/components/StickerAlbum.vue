<template>
  <view class="veil" @tap="close">
    <view class="sheet" @tap.stop>
      <view class="head">
        <view class="intro">
          <text class="title">{{ team ? '团队贴纸册' : '我的贴纸册' }}</text>
          <text class="meta">{{ managing ? '点减号删除照片，保留购买记录' : (team ? '团队可见' : '仅自己可见') + ' · ' + photos.length + ' 张' }}</text>
        </view>
        <button v-if="canManage" class="manage" :disabled="busy" @tap="managing = !managing">{{ managing ? '完成' : '管理' }}</button>
        <button class="close" aria-label="关闭贴纸册" @tap="close">×</button>
      </view>
      <view v-if="failed" class="notice" @tap="load(true)">部分照片未加载，点此重试</view>
      <scroll-view v-if="photos.length" scroll-y class="scroll">
        <view class="grid">
          <view v-for="item in photos" :key="item.key" class="tile" @tap="preview(item)">
            <image lazy-load class="photo" :src="item.imageUrl" mode="aspectFit"/>
            <text class="name">{{ item.name }}</text>
            <button v-if="managing && item.canDeletePhoto" class="remove" :aria-label="'删除' + item.name + '的照片'" @tap.stop="remove(item)">−</button>
          </view>
        </view>
      </scroll-view>
      <view v-else-if="!failed" class="empty">{{ pending || loading ? '正在加载照片…' : '买到后拍张照片，就会出现在这里。' }}</view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, shallowRef } from 'vue'
import { getSession } from '../utils/auth'
import { personalList, localShoppingList, deletePurchasePhoto } from '../utils/menuApi'

const props = defineProps({ items: Array, fromRecords: Boolean, team: Boolean, archived: Boolean, loading: Boolean })
const emit = defineEmits(['close','removed'])
const managing = ref(false)
const busy = ref(false)
const pending = ref(false)
const failed = ref(false)
const own = shallowRef([])
const photos = computed(() => (props.fromRecords ? props.items || [] : own.value).map(item => ({
  ...item, key: (item.local ? 'local' : item.listKey) + ':' + item.id
})))
const canManage = computed(() => !props.archived && photos.value.some(item => item.canDeletePhoto))

function fromList(list) {
  return (list?.gallery || []).map(photo => ({
    ...photo, local: !!list.local, personal: !!list.personal, listKey: list.listKey,
    canDeletePhoto: !!(list.local || photo.canDelete)
  }))
}
async function load(fresh = false) {
  if (pending.value) return
  pending.value = true
  failed.value = false
  try {
    const local = fromList(localShoppingList())
    const list = await personalList('get', {}, fresh).catch(() => null)
    own.value = [...fromList(list), ...local].sort((a,b) => b.updatedAt - a.updatedAt)
    failed.value = !list || !!list.galleryUnavailable
  } catch { failed.value = true }
  finally { pending.value = false }
}
if (!props.fromRecords) load()
function close() { if (!busy.value) emit('close') }
function preview(item) { uni.previewImage({ urls: [item.imageUrl] }) }
function remove(item) {
  if (!managing.value || !item.canDeletePhoto || props.archived || busy.value) return
  const session = getSession()
  uni.showModal({
    title: '删除「' + item.name + '」的照片？',
    content: (props.team ? '团队成员将无法再看到这张照片。' : '') + '购买记录会保留，之后可以重新补拍。',
    confirmText: '删除照片', confirmColor: '#bd422f',
    success: async ({confirm}) => {
      if (!confirm || busy.value || session !== getSession()) return
      busy.value = true
      try {
        await deletePurchasePhoto(item)
        if (session !== getSession()) return
        if (!photos.value.some(row => row.key !== item.key && row.canDeletePhoto)) managing.value = false
        own.value = own.value.filter(row => row.local !== item.local || row.id !== item.id)
        emit('removed',item)
        uni.showToast({title:'照片已删除',icon:'success'})
      } catch {
        uni.showToast({title:'删除失败，请刷新后重试',icon:'none'})
      } finally { busy.value = false }
    }
  })
}
</script>

<style scoped>
@import "./collection-sheet.css";
.grid { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:16rpx; padding:12rpx 0; }
.tile { position:relative; background:#faf7f0; border-radius:24rpx; text-align:center; padding:20rpx 10rpx; }
.photo { width:100%; height:156rpx; border-radius:16rpx; }
.name { display:block; font-size:25rpx; font-weight:700; overflow:hidden; white-space:nowrap; text-overflow:ellipsis; margin-top:8rpx; }
.sheet .manage { color:#955308; background:#fff2d9; font-size:26rpx; padding:0 24rpx; border-radius:30rpx; }
.remove { position:absolute; top:6rpx; right:6rpx; background:#cb493c; color:white; width:54rpx; height:54rpx; line-height:49rpx; border:4rpx solid white; border-radius:50%; font-size:38rpx; }
</style>
