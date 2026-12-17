<template>
  <view class="veil" @tap="close">
    <view class="sheet" @tap.stop>
      <view class="head">
        <button v-if="draft" class="back" @tap="back">‹ 返回</button>
        <view class="intro">
          <text class="title">{{ draft ? (draft.id ? '编辑偏好' : '新增偏好') : '专属偏好' }}</text>
          <text class="meta">{{ local ? '仅保存在本机' : '仅自己可见' }}</text>
        </view>
        <button v-if="!draft && legacy.length" class="back" :disabled="busy" @tap="local = !local">{{ local ? '个人偏好' : '本机偏好' }}</button>
        <button class="close" aria-label="关闭专属偏好" @tap="close">×</button>
      </view>
      <block v-if="draft">
        <scroll-view class="scroll" scroll-y>
          <view class="pair">
            <view class="field"><text>谁喜欢</text><input v-model="draft.recipient" maxlength="12" placeholder="例如：小玉"/></view>
            <view class="field"><text>物品名称</text><input v-model="draft.name" maxlength="40" placeholder="例如：冰美式"/></view>
          </view>
          <view class="field"><text>品牌</text><input v-model="draft.brand" maxlength="20" placeholder="选填"/></view>
          <view class="field"><text>购买地点</text>
            <view class="stores"><button v-for="place in stores" :key="place" :class="{active: draft.store === place}" @tap="draft.store = draft.store === place ? '' : place">{{ place }}</button></view>
          </view>
          <view class="field"><text>口味和规格</text><input v-model="draft.note" maxlength="70" placeholder="例如：大杯、少冰、无糖"/></view>
          <button v-if="draft.id" class="danger" :disabled="busy" @tap="remove">删除偏好</button>
        </scroll-view>
        <button class="primary" :disabled="busy || !draft.recipient.trim() || !draft.name.trim()" @tap="save">{{ busy ? '保存中…' : '保存偏好' }}</button>
      </block>
      <block v-else>
        <view v-if="!local && failed" class="notice" @tap="load">加载失败，点此重试</view>
        <view v-else-if="!preferences.length" class="empty">{{ busy ? '加载中…' : '记下喜欢的品牌、口味和规格，下次一键加入清单。' }}</view>
        <scroll-view v-else scroll-y class="scroll">
          <view v-for="pref in preferences" :key="pref.id" class="pref" @tap="edit(pref)">
            <view class="intro">
              <text class="name">{{pref.recipient}} · {{pref.name}}</text>
              <text class="meta">{{describe(pref)}}</text>
            </view>
            <text class="edit">编辑</text>
            <button class="add" aria-label="加入待买清单" :disabled="busy" @tap.stop="add(pref)">＋</button>
          </view>
        </scroll-view>
        <button class="primary" :disabled="busy || (!local && failed)" @tap="edit()">＋ 新增偏好</button>
      </block>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, shallowRef } from 'vue'
import { personalList, localShoppingList, getErrorMessage } from '../utils/menuApi'
const emit = defineEmits(['close'])
const stores = ['超市','菜场','饮品店','其他']
const local = ref(false)
const legacy = shallowRef(localShoppingList().preferences || [])
const cloud = shallowRef([])
const preferences = computed(() => local.value ? legacy.value : cloud.value)
const draft = ref(null)
const busy = ref(false)
const failed = ref(false)
const id = prefix => prefix + '-' + Date.now() + '-' + Math.random().toString(36).slice(2)
function describe(p) { return [p.brand,p.store,p.note].filter(Boolean).join(' · ') }
function fields(p) {
  return {recipient:p.recipient.trim(),name:p.name.trim(),brand:(p.brand||'').trim(),store:p.store||'',note:(p.note||'').trim()}
}
async function load() {
  if (busy.value) return
  busy.value = true
  try {
    cloud.value = (await personalList('get', {}, failed.value)).preferences || []
    failed.value = false
  } catch { failed.value = true }
  finally { busy.value = false }
}
load()
function close() { if (!busy.value || !draft.value) emit('close') }
function back() { if (!busy.value) draft.value = null }
function edit(pref = {}) {
  if (!busy.value) draft.value = {recipient:'',name:'',brand:'',store:'',note:'', ...pref, key:pref.id || id('pref')}
}
async function change(operation, payload, title) {
  if (busy.value) return
  const onDevice = local.value
  busy.value = true
  try {
    const list = await (onDevice ? localShoppingList : personalList)(operation,payload)
    if (onDevice) legacy.value = list.preferences || []
    else cloud.value = list.preferences || []
    if (!legacy.value.length) local.value = false
    draft.value = null
    uni.showToast({title, icon:'success'})
  } catch (error) {
    uni.showToast({title:getErrorMessage(error,'操作失败，请重试'),icon:'none'})
  } finally { busy.value = false }
}
function save() {
  const item = fields(draft.value)
  if (item.name && item.recipient) return change('savePreference',{item, preferenceId:draft.value.key},'偏好已保存')
}
function add(pref) {
  return change('add',{itemId:id('item'),item:{...fields(pref),kind:'buy'}},'已加入待买清单')
}
function remove() {
  const preferenceId = draft.value.id
  uni.showModal({title:'删除这条偏好？',content:draft.value.recipient+' · '+draft.value.name,confirmText:'删除',confirmColor:'#bd422f',
    success:({confirm})=>{ if(confirm) change('removePreference',{preferenceId},'偏好已删除') }})
}
</script>

<style scoped>
@import "./collection-sheet.css";
.sheet .back,.edit { background:transparent; color:#945605; font-size:25rpx; }
.pair,.stores,.pref { display:flex; align-items:center; gap:16rpx; }
.pref { padding:22rpx 0; border-top:1px solid #eeeae4; }
.name { font-size:29rpx; font-weight:700; }
.intro { overflow-wrap:anywhere; }
.sheet .add { border-radius:50%; width:66rpx; line-height:66rpx; background:#fff3db; color:#88500a; }
.field { flex:1; min-width:0; margin-bottom:22rpx; font-size:25rpx; font-weight:600; color:#645e56; }
.field input,.stores button { background:#f6f5f2; border-radius:18rpx; margin-top:10rpx; color:#28241f; font-size:27rpx; font-weight:400; }
.field input { height:82rpx; padding:0 20rpx; }
.stores button { flex:1; line-height:72rpx; }
.stores .active { background:#ffedc6; color:#864600; }
.sheet .primary { margin-top:22rpx; font-size:30rpx; line-height:90rpx; border-radius:24rpx; background:#ffa10a; color:#392400; }
.sheet .primary[disabled] { opacity:.48; }
.sheet .danger { background:transparent; color:#b83e31; font-size:26rpx; }
</style>
