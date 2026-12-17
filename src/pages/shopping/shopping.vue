<template>
  <view class="page">
    <text class="brand">Corn's Menu</text>
    <view class="scope">
      <view class="team-heading"><text class="title">{{ shared ? room?.teamName || '团队清单' : local ? '以前的本机清单' : '个人清单' }}</text></view>
      <button v-if="shared" class="quiet" @tap="manageTeams">团队设置 ›</button>
      <button v-else-if="local" class="quiet" @tap="switchPrivateScope">个人 ›</button>
      <button v-else class="quiet" @tap="openPacks">出门检查 ›</button>
    </view>
    <text class="team-sub">{{shared ? (room ? room.memberCount+' 人共享 · 新增事项团队可见':'正在验证团队…') : local ? '仅此设备可见' : '仅自己可见 · 标记「本机」的事项不上传'}}{{room?' · '+totalPending+' 件待办':''}}</text>
    <view v-if="error" class="sync-message" @tap="refresh()">{{ error }} · 点此重试</view>

    <view v-if="!room && !error" class="panel empty">正在整理清单…</view>
    <template v-if="room">
      <view class="panel checklist">
        <text v-if="!shared && !local && pendingCount>1" class="item-meta drag-tip">长按左侧手柄拖动排序</text>
        <view class="kind-tabs">
          <button v-for="tab in kindTabs" :key="tab.key" class="kind-tab" :class="{ selected: tab.key === kind }" :disabled="busy" @tap="pickKind(tab.key)">
            {{ tab.label }}<text v-if="tab.count" class="tab-count">{{ tab.count }}</text>
          </button>
        </view>
        <view class="composer">
          <image v-if="quickName.trim()" class="quick-sticker" :src="stickerFor({ name: quickName })" mode="aspectFit" />
          <input v-model="quickName" class="quick-input" confirm-type="done" maxlength="40" :placeholder="activeKind.example" @confirm="addQuick" />
          <button class="primary add" @tap="addQuick" :disabled="busy || !quickName.trim()">添加</button>
        </view>

        <view v-if="kind === 'buy' || pendingCount" class="list-heading list-actions">
          <view class="list-options" v-if="kind === 'buy'">
            <button class="quiet preferences-link" @tap="showPreferences = true">专属偏好</button>
            <button class="quiet filter" @tap="selectFilter">{{ storeFilter || '所有店铺' }} ▾</button>
          </view>
          <text v-else class="store-name">{{ activeKind.pending }} · {{ pendingCount }}</text>
          <button v-if="pendingCount" class="reminder-link" :disabled="!reminderItems.length || busy" @tap="openReminder">
            <view class="clock-icon" />微信提醒预览
          </button>
        </view>
        <view v-if="shared && pendingCount && (mineCount || onlyMine)" class="tools">
          <button class="mine-filter" :class="{ active: onlyMine }" @tap="onlyMine = !onlyMine">
            {{ onlyMine ? '查看全部' : '我认领的' }} · {{ onlyMine ? storeItems.length : mineCount }}
          </button>
          <text class="item-meta">{{ visibleCount }} 件</text>
        </view>
        <view v-if="!groups.length" class="empty">
          <text v-if="onlyMine">还没有你认领的物品</text>
          <text v-else>{{ storeFilter ? '这家店暂时没有待买的东西' : activeKind.empty }}</text>
        </view>
        <view v-for="group in groups" :key="group.store" class="store-group">
          <text v-if="kind === 'buy' && (group.store !== '待归类' || groups.length > 1)" class="store-name">{{ group.store }}</text>
          <view v-for="item in group.items" :key="item.id" class="item sortable" :class="{dragging:drag===item.id, target:drop===item.id}">
            <view v-if="!shared && !local && pendingCount>1" class="handle" @longpress="startDrag(item)" @touchmove.stop.prevent="dragMove" @touchend="endDrag" @touchcancel="cancelDrag">⠿</view>
            <button class="checkbox" :aria-label="activeKind.done" :disabled="busy || item.claim === 'other'" @tap="setStatus(item, 'done')" />
            <image lazy-load class="item-sticker" :src="stickerFor(item)" mode="aspectFit" @tap="openItem(item)" />
            <view class="item-copy" @tap="openItem(item)">
              <text class="item-name">{{item.pinned ? '置顶 · ' : ''}}{{ item.name }}</text>
              <text v-if="item.hint" class="item-meta">{{item.hint}}</text>
              <text v-if="shared && item.addedBy" class="item-meta">{{ item.addedBy }}{{ activeKind.intent }}{{ item.claim === 'other' && item.claimName ? ' · ' + item.claimName + '负责' : '' }}</text>
              <text v-if="item.recipient || item.brand || item.note" class="item-meta">{{ describeItem(item) }}</text>
            </view>
            <button v-if="shared" class="claim" :class="item.claim" :disabled="busy || item.claim === 'other'" @tap="toggleClaim(item)">
              {{ item.claim === 'mine' ? '我已认领' : item.claim === 'other' ? '已被认领' : activeKind.claim }}
            </button>
            <button class="quiet more" aria-label="商品选项" @tap="itemActions(item)">···</button>
          </view>
        </view>
        <button v-if="shared && kind === 'buy'" class="surprise-link" @tap="openSurprise">♡ 偷偷带给你</button>
      </view>

      <view v-if="claims.length" class="panel archive">
        <text class="section-title">我认领的团队事项</text>
        <view v-for="task in claims" :key="task.uid" class="item" @tap="openClaim(task)"><image lazy-load class="item-sticker" mode="aspectFit" :src="defaultSticker(task.name)"/><text class="item-copy">{{task.name}}</text><text class="quiet">{{task.team}} ›</text></view>
      </view>
      <view v-if="deferred.length" class="panel archive">
        <text class="section-title">下次再买</text>
        <view v-for="item in deferred" :key="item.id" class="item">
          <image lazy-load class="item-sticker" :src="stickerFor(item)" mode="aspectFit" />
          <view class="item-copy" @tap="openItem(item)">
            <text class="item-name">{{ item.name }}</text>
            <text class="item-meta">{{ describeItem(item) || item.store }}</text>
          </view>
          <button class="quiet" :disabled="busy" @tap="setStatus(item, 'pending')">放回待买</button>
        </view>
      </view>

      <view v-if="done.length" class="panel archive">
        <view class="list-heading" @tap="showDone = !showDone">
          <text class="section-title">{{ activeKind.done }} <text class="count">{{ done.length }}</text></text>
          <button class="quiet">{{ showDone ? '收起' : '查看' }}</button>
        </view>
        <text v-if="!showDone && done[0]?.broughtBack" class="item-meta sweet">{{ done[0].name }} · 带回来啦 ♡</text>
        <view v-for="item in shownDone" :key="item.id" class="item">
          <image lazy-load class="item-sticker" :src="stickerFor(item)" mode="aspectFit" />
          <view class="item-copy">
            <text class="item-name">{{ item.name }}</text>
            <text v-if="item.recipient" class="item-meta">给{{ item.recipient }} {{ item.surprise ? item.note : '' }}</text>
            <text class="item-meta sweet">{{ item.buyerName ? item.buyerName + activeKind.verb : '未记录成员' }}{{ item.broughtBack ? ' · 带回来啦 ♡' : '' }}</text>
          </view>
          <button v-if="shared && (item.canThank || item.thankCount)" class="love" :disabled="busy || !item.canThank" @tap="thank(item)">{{item.thanked?'♥':'♡'}} {{item.thankCount || '谢谢你'}}</button>
          <button class="quiet more" aria-label="已买商品选项" @tap="itemActions(item)">···</button>
        </view>
      </view>

      <view v-if="repeatItems.length" class="panel repeat">
        <text class="section-title">{{ kind === 'buy' ? '再买一次' : '再次添加' }}</text>
        <view class="repeat-items">
          <button v-for="item in repeatItems" :key="item.id" class="quiet repeat-item" :disabled="busy" @tap="repeat(item)">＋ {{ item.recipient ? item.recipient + ' · ' : '' }}{{ item.name }}</button>
        </view>
      </view>
    </template>

    <view v-if="room && !shared && !local && kind === 'buy'" class="panel menu">
      <view class="list-heading">
        <text class="section-title">我的物品库</text>
        <button class="quiet" @tap="goMenu">全部物品 ›</button>
      </view>
      <view v-if="room && menuShortcuts.length" class="shortcuts">
        <button v-for="product in menuShortcuts" :key="product.id" class="shortcut" :disabled="busy" @tap="addMenuProduct(product)">
          <image class="shortcut-image" :src="product.imageUrl || stickerFor(product)" mode="aspectFit" />
          <view class="shortcut-copy">
            <text>{{ product.name }}</text>
            <text v-if="product.defaultSugar" class="item-meta">{{ product.defaultSugar }}</text>
          </view>
          <text class="shortcut-plus">＋</text>
        </button>
      </view>
    </view>

    <view v-if="room && showPreferences && !editing" class="overlay" @tap="showPreferences = false">
      <view class="sheet favorites" @tap.stop>
        <view class="list-heading">
          <text class="section-title">专属偏好</text>
          <button class="quiet" @tap="showPreferences = false">关闭</button>
        </view>
        <button v-if="legacy?.preferences?.length" class="quiet" @tap="oldPrefs">查看以前的本机偏好 ›</button>
        <text v-if="!preferences.length" class="item-meta">记下喜欢的品牌、口味和规格，下次一键加入清单。</text>
        <scroll-view v-else scroll-y class="preference-list">
          <view v-for="pref in preferences" :key="pref.id" class="favorite">
            <view class="initial" @tap="openPreference(pref)">{{ initialOf(pref.recipient) }}</view>
            <view class="item-copy" @tap="openPreference(pref)">
              <text class="item-name">{{ pref.name }}</text>
              <text class="item-meta">{{ describeItem(pref) }}</text>
            </view>
            <button class="favorite-add" :disabled="busy" aria-label="加入待买清单" @tap="addPreference(pref)">＋</button>
          </view>
        </scroll-view>
        <button class="primary" :disabled="busy" @tap="openPreference()">＋ 新增偏好</button>
      </view>
    </view>
    <view v-if="reminding" class="overlay" @tap="closeReminder">
      <view class="sheet" @tap.stop>
        <view class="list-heading"><text class="section-title">微信提醒预览</text><button class="quiet" @tap="closeReminder">关闭</button></view>
        <text class="label">选择提醒时间</text>
        <view class="date-row">
          <picker mode="date" :value="reminderDay" :start="today" @change="reminderDay = $event.detail.value">
            <view class="date-value">{{ reminderDay === today ? '今天' : reminderDay }} <text>⌄</text></view>
          </picker>
          <picker mode="time" :value="reminderTime" @change="reminderTime = $event.detail.value">
            <view class="date-value">{{ reminderTime }} <text>⌄</text></view>
          </picker>
        </view>
        <ReminderDelivery :title="reminderContent" :day="reminderDay" :time="reminderTime" @close="closeReminder" />
      </view>
    </view>
    <view v-if="editing" class="overlay" @tap="closeItem">
      <view class="sheet" @tap.stop>
        <view class="list-heading"><text class="section-title">{{ editingPreference ? '专属偏好' : '物品详情' }}</text><button class="quiet" @tap="closeItem">关闭</button></view>
        <text class="label">{{ editingPreference ? '谁喜欢' : '给谁（选填）' }}</text>
        <input v-model="draft.recipient" class="field" maxlength="12" placeholder="例如：小玉" />
        <text class="label">物品名称</text>
        <input v-model="draft.name" class="field" maxlength="40" />
        <text class="label">品牌（选填）</text>
        <input v-model="draft.brand" class="field" maxlength="20" placeholder="例如：光明" />
        <text v-if="kind === 'buy'" class="label">在哪买</text>
        <view v-if="kind === 'buy'" class="repeat-items">
          <button v-for="store in stores" :key="store" class="quiet" :class="{ selected: draft.store === store }" @tap="draft.store = draft.store === store ? '' : store">{{ store }}</button>
        </view>
        <text class="label">{{ kind === 'buy' ? '口味与规格（选填）' : '备注（选填）' }}</text>
        <input v-model="draft.note" class="field" maxlength="70" :placeholder="kind === 'buy' ? '例如：大盒、无糖' : '例如：带两份'" />
        <view v-if="!room.local && !editing.local && !editingPreference" class="photo-actions">
          <button class="quiet" :disabled="busy" @tap="choosePhoto">{{ draft.photoPath || (editing.hasPhoto && !draft.removePhoto) ? '换照片' : '添加照片' }}</button>
          <button v-if="draft.photoPath || (editing.hasPhoto && !draft.removePhoto)" class="quiet" @tap="previewPhoto">查看照片</button>
          <button v-if="draft.photoPath || (editing.hasPhoto && !draft.removePhoto)" class="quiet leave" @tap="removePhoto">移除照片</button>
        </view>
        <text v-if="editingPreference" class="item-meta privacy">{{ shared ? '这份偏好会与当前团队共享' : '仅自己可见' }}</text>
        <button class="primary" :disabled="busy || !draft.name.trim() || (editingPreference && !draft.recipient.trim())" @tap="saveItem">{{ busy ? '保存中…' : editingPreference ? '保存偏好' : '保存详情' }}</button>
        <button v-if="editingPreference && editing.id" class="expand leave" :disabled="busy" @tap="removePreference">删除偏好</button>
      </view>
    </view>
    <view v-if="surprise" class="overlay" @tap="closeSurprise">
      <view class="sheet" @tap.stop>
        <view class="list-heading">
          <text class="section-title">偷偷带给你 ♡</text>
          <button class="quiet" @tap="closeSurprise">取消</button>
        </view>
        <text class="item-meta">准备时只有你知道。点完成后，心意与照片对团队可见。</text>
        <view class="composer">
          <image class="quick-sticker" :src="stickerFor({ name: surprise.name || '礼物' })" mode="aspectFit" />
          <input v-model="surprise.name" class="quick-input" maxlength="40" placeholder="今天顺路带了什么？" />
        </view>
        <picker :range="room.members" @change="surprise.recipient=room.members[$event.detail.value]">
          <view class="field">{{surprise.recipient || '选择送给谁'}}　⌄</view>
        </picker>
        <input v-model="surprise.note" class="field" maxlength="70" placeholder="想对 TA 说的话（选填）"/>
        <button class="primary" :disabled="busy || !surprise.name.trim() || !surprise.recipient" @tap="saveSurprise">完成并分享给团队</button>
      </view>
    </view>
    <view v-if="sharing" class="overlay" @tap="sharing=null">
      <view class="sheet" @tap.stop>
        <view class="list-heading"><text class="section-title">分享到团队</text><button class="quiet" @tap="sharing=null">取消</button></view>
        <scroll-view scroll-y class="preference-list"><view v-for="team in sharing.teams" :key="team.listKey" class="item" @tap="confirmShare(team)">{{team.teamName}} ›</view></scroll-view>
      </view>
    </view>
    <view v-if="memory && !sharing && !editing && !showPreferences && !surprise && !reminding" class="memory-bar">
      <image lazy-load class="item-sticker" :src="stickerFor(memory)" mode="aspectFit" />
      <view class="item-copy">
        <text class="memory-title">{{activeKind.done}} ♡</text>
        <text class="memory-name">{{ memory.name }}</text>
      </view>
      <button class="primary" @tap="takeMemory">拍照留念</button>
      <button class="quiet" @tap="setStatus(memory,'pending')">撤销</button>
    </view>
    <BottomNav :active="shared || local || showPreferences ? 'detail' : 'personal'" :parent="shared ? 'teams' : 'personal'" />
    <StickerCamera v-if="photoTarget" :item="photoTarget" @close="photoTarget=null"/>
  </view>
</template>

<script setup>
import { choosePhotos } from '../../utils/photos'
import StickerCamera from '../../components/StickerCamera.vue'
import { computed, ref, shallowRef } from 'vue'
const photoTarget = shallowRef(null)
import { onLoad, onShow, onHide, onUnload, onPullDownRefresh } from '@dcloudio/uni-app'
import ReminderDelivery from '../../components/ReminderDelivery.vue'
import BottomNav from '../../components/BottomNav.vue'
import { getSession } from '../../utils/auth'
import { getOverview, personalList, getErrorMessage, getShoppingList, localShoppingList, listProducts, uploadShoppingPhoto, observeStickers } from '../../utils/menuApi'
import {arranged,taskKey,keyFor,readBoard,localItems,renew,repeatRules,schedule} from '../../utils/planner'
import { stickerIndex, defaultSticker } from '../../utils/stickers'

import {peekRead} from '../../utils/reads'
const kinds = [
  { key: 'need', label: '我需要', intent: '需要', example: '例如：充电宝', pending: '待准备', claim: '我来备', done: '已备好', verb: '备好了', empty: '还缺什么？先记在这里。' },
  { key: 'bring', label: '我要带', intent: '添加', example: '例如：野餐垫', pending: '待携带', claim: '我来带', done: '已带上', verb: '带上了', empty: '记下出门前要带上的东西。' },
  { key: 'buy', label: '我要买', intent: '添加', example: '例如：鸡蛋一盒', pending: '待买', claim: '我来买', done: '已买到', verb: '买了', empty: '还没有待买的东西' }
]
const kind = ref('buy')
const activeKind = computed(() => kinds.find(tab => tab.key === kind.value))
const local = ref(false)
const shared = ref(false)
const legacy=shallowRef(null)
const board=shallowRef({pins:[],order:[]})
const rules=shallowRef([])
const claims=shallowRef([])
let includeClaims=false
function oldPrefs(){uni.redirectTo({url:'/pages/shopping/shopping?scope=local&prefs=1'})}
function switchPrivateScope() {
  if (shared.value || busy.value) return
  uni.redirectTo({url:'/pages/shopping/shopping?scope='+(local.value ? 'private' : 'local')+'&kind='+kind.value})
}
let teamKey = ''
let initialKind = ''
onLoad(query => {
  includeClaims=query?.all==='1'
  teamKey = query?.key || ''
  shared.value = !!teamKey
  local.value = !shared.value && query?.scope === 'local'
  if (kinds.some(tab => tab.key === query?.kind)) initialKind = query.kind
  showPreferences.value = query?.prefs === '1' && !shared.value
})
const stores = ['超市', '菜场', '饮品店', '其他']
const room = shallowRef(null)
const busy = ref(false)
const surprise = ref(null)
const memory = ref(null)
const cloudSticker=computed(()=>stickerIndex(room.value?.gallery))
const localSticker=computed(()=>stickerIndex(legacy.value?.gallery))
const stickerFor=i=>i.rawId?localSticker.value({...i,id:i.rawId}):cloudSticker.value(i)
let memoryTimer
let needsRefresh = false
const error = ref('')
const showDone = ref(false)
const quickName = ref('')
const storeFilter = ref('')
const menuShortcuts = shallowRef([])
const editing = ref(null)
const draft = ref({})
const editingPreference = ref(false)
const showPreferences = ref(false)
const onlyMine = ref(false)
const reminding = ref(false)
const reminderDay = ref('')
const reminderTime = ref('')
const today = ref('')
let refreshTimer
let reading = false
let requestVersion = 0
let pendingAdd = null

const allItems = computed(() => [...(room.value?.items||[]),...localItems(legacy.value)])
const kindTabs = computed(() => kinds.map(tab => ({
  ...tab,
  count: allItems.value.filter(item => (item.kind || 'buy') === tab.key && item.status === 'pending').length
})))
const totalPending = computed(() => kindTabs.value.reduce((sum, tab) => sum + tab.count, 0))
const items = computed(() => allItems.value.filter(item => (item.kind || 'buy') === kind.value))
const preferences = computed(() => room.value?.preferences || [])
const ruleIndex = computed(() => new Map(rules.value.map(rule => [rule.uid,rule])))
const pinIndex = computed(() => new Set(board.value.pins))
const pending = computed(() => {
  const list=items.value.filter(item=>item.status==='pending')
  if(shared.value||local.value)return list
  const byTask = ruleIndex.value
  const pins = pinIndex.value
  return arranged(list,board.value).map(i=>{
    const key = taskKey(i)
    const rule = byTask.get(key)
    return {...i,pinned:pins.has(key),hint:[i.local?'本机':'',rule?(rule.days===1?'每天':'每周'):'',i.store].filter(Boolean).join(' · ')}
  })
})
const pendingCount = computed(() => pending.value.length)
const storeItems = computed(() => pending.value.filter(item => !storeFilter.value || (item.store || '待归类') === storeFilter.value))
const mineCount = computed(() => storeItems.value.filter(item => item.claim === 'mine').length)
const visibleCount = computed(() => onlyMine.value ? mineCount.value : storeItems.value.length)
const deferred = computed(() => items.value.filter(item => item.status === 'deferred'))
const done = computed(() => items.value.filter(item => item.status === 'done').sort((a, b) => b.updatedAt - a.updatedAt))
const shownDone = computed(() => showDone.value ? done.value : [])
const groups = computed(() => !shared.value&&!local.value ? (storeItems.value.length?[{store:'待归类',items:storeItems.value}]:[]) : ['', ...stores]
  .map(store => ({
    store: store || '待归类',
    items: storeItems.value.filter(item => (item.store || '') === store && (!onlyMine.value || item.claim === 'mine'))
  }))
  .filter(group => group.items.length))
const single=ref(null)
const reminderItems = computed(() => single.value && reminding.value ? [single.value] : groups.value.reduce((list, group) =>
  list.concat(group.items.filter(item => item.claim !== 'other')), []))
const repeatItems = computed(() => {
  const seen = new Set()
  return done.value.filter(item => {
    const key = [item.name, item.recipient, item.brand, item.note, item.store].join('\n')
    if (seen.has(key)) return false
    seen.add(key)
    return true
  }).slice(0, 6)
})

onShow(() => {
  if (!getSession()) {
    uni.reLaunch({ url: '/pages/index/index' })
    return
  }
  observeStickers(stickerReady, true)
  if (!shared.value && !local.value) {
    board.value=readBoard();rules.value=repeatRules();legacy.value=localShoppingList()
    if(includeClaims) loadClaims()
    const cached=peekRead('personal')
    if(cached && !room.value){
      room.value=cached
      if(initialKind)pickKind(initialKind)
      else if(!showPreferences.value)showPendingKind()
    }
  }
  refresh()
  if (kind.value==='buy' && room.value) loadShortcuts()
  clearInterval(refreshTimer)
  if (!local.value) refreshTimer = setInterval(() => refresh(true), 20000)
})
onHide(stopPolling)
onUnload(() => {
  stopPolling()
  dismissMemory()
})
onPullDownRefresh(async () => {
  await refresh(true)
  uni.stopPullDownRefresh()
})

function stopPolling() {
  observeStickers(stickerReady, false)
  clearInterval(refreshTimer)
}

function stickerReady() {
  needsRefresh = true
  if (!busy.value && !reading) refresh()
}

async function refresh(fresh = false) {
  if (reading || busy.value || drag.value) return
  reading = true
  needsRefresh = false
  const version = requestVersion
  try {
    const data = local.value ? localShoppingList() : shared.value
      ? await getShoppingList('get', { listKey:teamKey, withStickers:true },fresh)
      : await personalList('get',{},fresh)
    if (version !== requestVersion) return
    if (!data || (shared.value && data.listKey !== teamKey)) throw {code:'shopping-team-missing'}
    if (data.archived) return uni.redirectTo({url:'/pages/stats/stats?key='+teamKey})
    const initial = !room.value
    room.value = data
    if (data.personal && legacy.value && rules.value.length) renew(data,legacy.value).then(changed=>{if(changed){rules.value=repeatRules();legacy.value=localShoppingList();refresh()}}).catch(()=>toast('重复待办同步失败'))
    if (initial && initialKind) pickKind(initialKind)
    else if (initial && !showPreferences.value) showPendingKind()
    if (!pendingCount.value && !reminding.value) onlyMine.value = false
    if (memory.value && (!done.value.some(item => item.id === memory.value.id && item.updatedAt === memory.value.updatedAt) ||
      room.value.listKey !== memory.value.listKey)) dismissMemory()
    error.value = data?.galleryUnavailable ? '部分贴纸暂时无法显示' : ''
  } catch (failure) {
    if (version !== requestVersion) return
    if (failure.code === 'shopping-team-missing') {
      room.value = null
      editing.value = null
      surprise.value = null
      reminding.value = false
      showPreferences.value = false
      dismissMemory()
    }
    error.value = getErrorMessage(failure, '清单暂时无法同步')
  } finally {
    reading = false
    if (needsRefresh) refresh(true)
  }
}

function loadShortcuts(){
  if(shared.value||local.value||showPreferences.value||menuShortcuts.value.length)return
  listProducts().then(products=>{menuShortcuts.value=products.slice(0,4)}).catch(()=>{})
}
function pickKind(key) {
  if(key==='buy')loadShortcuts()
  kind.value = key
  onlyMine.value = false
  storeFilter.value = ''
  showDone.value = false
  dismissMemory()
}

function showPendingKind() {
  const first = kindTabs.value.find(tab => tab.count)
  pickKind(kindTabs.value.some(tab => tab.key === 'buy' && tab.count) ? 'buy' : first?.key || 'buy')
}

function manageTeams() {
  uni.redirectTo({url:'/pages/mine/mine?teams=1&key='+teamKey})
}
function openPacks() { uni.redirectTo({url:'/pages/home/home?packs=1'}) }

async function change(operation, payload = {}) {
  if (busy.value) return false
  requestVersion += 1
  busy.value = true
  try {
    if (!shared.value && !local.value && payload.itemId?.startsWith('local:')) {
      legacy.value=localShoppingList(operation,{...payload,itemId:payload.itemId.slice(6)})
    } else if (room.value?.local) {
      room.value = localShoppingList(operation, payload)
    } else {
      room.value = shared.value
        ? await getShoppingList(operation, { ...payload, listKey:teamKey, withStickers:true })
        : await personalList(operation,payload)
      error.value = ''
    }
    if (!pendingCount.value) onlyMine.value = false
    if (memory.value?.id === payload.itemId && ['status', 'remove'].includes(operation)) dismissMemory()
    return true
  } catch (failure) {
    uni.showToast({ title: getErrorMessage(failure, '操作失败，请重试'), icon: 'none' })
    if (['shopping-team-missing', 'shopping-claimed', 'shopping-not-pending', 'shopping-item-missing'].includes(failure.code)) {
      setTimeout(refresh, 0)
    }
    return false
  } finally {
    busy.value = false
    if (needsRefresh) refresh()
  }
}

async function addListItem(item, sourceId = '') {
  if (busy.value) return false
  item = { ...item, kind: kind.value }
  const key = JSON.stringify([item, sourceId])
  if (pendingAdd?.key !== key) {
    pendingAdd = { key, id: `item-${Date.now()}-${Math.random().toString(36).slice(2)}` }
  }
  const added = await change('add', { itemId: pendingAdd.id, item, sourceId })
  if (added) {
    pendingAdd = null
    onlyMine.value = false
    if (storeFilter.value !== (item.store || '待归类')) storeFilter.value = ''
  }
  return added
}

async function addQuick() {
  const name = quickName.value.trim()
  if (!name) return
  const store = stores.includes(storeFilter.value) ? storeFilter.value : ''
  if (await addListItem({ name, store }) && quickName.value.trim() === name) quickName.value = ''
}

function describeItem(item) {
  return [item.recipient, item.brand, item.note].filter(Boolean).join(' · ')
}

function initialOf(recipient) {
  const letters = Array.from(recipient)
  return letters.length > 1 && ['小', '阿'].includes(letters[0]) ? letters[1] : letters[0]
}

function itemFields(item) {
  const { name = '', recipient = '', brand = '', note = '', store = '' } = item
  return { name: name.trim(), recipient: recipient.trim(), brand: brand.trim(), note: note.trim(), store }
}

async function repeat(item) {
  if (await addListItem(itemFields(item), item.id)) {
    uni.showToast({ title: '已加到' + activeKind.value.label, icon: 'success' })
  }
}

function toggleClaim(item) {
  if (item.claim === 'other') return
  return change(item.claim === 'mine' ? 'release' : 'claim', { itemId: item.id })
}

function dayString(date) {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function openReminder() {
  single.value=null
  if (!reminderItems.value.length) return
  const target = new Date(Date.now() + 30 * 60000)
  today.value = dayString(new Date())
  reminderDay.value = dayString(target)
  reminderTime.value = [target.getHours(), target.getMinutes()].map(n => String(n).padStart(2, '0')).join(':')
  reminding.value = true
}

function closeReminder() {
  reminding.value = false
}

const reminderContent = computed(() => {
  const items = reminderItems.value
  if (single.value) return single.value.name
  if (!items.length) return ''
  return activeKind.value.pending + ' ' + items.length + ' 件 · ' +
    items.slice(0,5).map(i => i.name).join('、') + (items.length > 5 ? '等' : '')
})

function openPreference(pref = {}) {
  if (busy.value) return
  editingPreference.value = true
  editing.value = pref
  draft.value = { ...itemFields(pref), preferenceId: pref.id || `pref-${Date.now()}-${Math.random().toString(36).slice(2)}` }
}

async function addPreference(pref) {
  if (await addListItem(itemFields(pref))) {
    showPreferences.value = false
    uni.showToast({ title: '已按偏好加入清单', icon: 'success' })
  }
}

function removePreference() {
  const preferenceId = editing.value.id
  uni.showModal({
    title: '删除这条偏好？',
    content: `${draft.value.recipient} · ${draft.value.name}`,
    confirmText: '删除',
    success: async ({ confirm }) => {
      if (confirm && await change('removePreference', { preferenceId })) closeItem()
    }
  })
}

async function addMenuProduct(product) {
  const brand = product.brand === '自定义' ? '' : product.brand || ''
  const note = [product.defaultSugar, product.desc === '暂无描述' ? '' : product.desc].filter(Boolean).join('、')
  const store = Number(product.category) <= 2 ? '饮品店' : ''
  if (await addListItem({ name: product.name, brand, note, store })) {
    uni.showToast({ title: '已加到待买清单', icon: 'success' })
  }
}

function selectFilter() {
  uni.showActionSheet({
    itemList: ['所有店铺', ...stores, '待归类'],
    success: ({ tapIndex }) => {
      storeFilter.value = tapIndex === stores.length + 1 ? '待归类' : stores[tapIndex - 1] || ''
    }
  })
}

function dismissMemory() {
  clearTimeout(memoryTimer)
  memory.value = null
}

function offerMemory(id) {
  dismissMemory()
  const item = done.value.find(entry => entry.id === id)
  if (!item || item.hasSticker || item.sticker) return
  memory.value = { ...item, personal: Boolean(room.value.personal), local: Boolean(room.value.local), listKey: room.value.listKey }
  memoryTimer = setTimeout(dismissMemory, 8000)
}

function takeMemory() {
  photoTarget.value = photoItem(memory.value)
  dismissMemory()
}

async function setStatus(item, status, broughtBack = false) {
  const saved = await change('status', { itemId: item.id, status, broughtBack, ...(item===memory.value && !local.value && !item.rawId?{undoAt:item.updatedAt}:{}) })
  if (saved && status === 'done') offerMemory(item.id)
  return saved
}

function openSurprise() {
  surprise.value = { note:'', id: 'gift-' + Date.now() + '-' + Math.random().toString(36).slice(2), name: '', recipient: '' }
}

function closeSurprise() {
  if (!busy.value) surprise.value = null
}

async function saveSurprise() {
  if (busy.value || !surprise.value?.name.trim()) return
  const itemId = surprise.value.id
  if (await change('surprise', { forMember:true, itemId, item: itemFields(surprise.value) })) {
    closeSurprise()
    offerMemory(itemId)
  }
}

function itemActions(item) {
  if (item.claim === 'other') {
    openItem(item)
    return
  }
  const buy = kind.value === 'buy'
  const actions = item.status === 'done'
    ? (buy ? ['再买一次', '存为偏好', '撤回已买', '删除'] : ['再次添加', '撤回完成', '删除'])
    : (buy ? ['编辑详情', '移到其他清单', '存为偏好', '缺货，下次再买', '删除'] : ['编辑详情', '移到其他清单', '删除'])
  if (buy && item.status === 'done' && !item.hasSticker && !item.sticker) actions.unshift('拍照留念')
  if (shared.value && item.claim === 'mine') actions.unshift('取消认领')
  if (buy && item.status === 'pending') {
    if (item.claim === 'mine') actions.splice(actions.indexOf('存为偏好'), 1)
    actions.splice(3, 0, '已买 · 带回来啦')
  }
  if(!shared.value&&!local.value&&item.status==='pending') actions.splice(0,actions.length,item.pinned?'取消置顶':'置顶','预览微信提醒','重复待办','分享给团队','更多操作','删除')
  uni.showActionSheet({
    itemList: actions,
    success: ({ tapIndex }) => {
      const selected = actions[tapIndex]
      if(selected==='更多操作') return moreOptions(item)
      if(selected==='分享给团队') return share(item)
      if(selected==='重复待办') return setRoutine(item)
      if(selected==='预览微信提醒'){openReminder();single.value=item;return}
      if(selected==='置顶'||selected==='取消置顶') return pin(item)
      if (selected === '取消认领') toggleClaim(item)
      if (selected === '拍照留念') {
        dismissMemory()
        photoTarget.value = photoItem(item)
      }
      if (selected === '再买一次' || selected === '再次添加') repeat(item)
      if (selected === '移到其他清单') moveItem(item)
      if (selected === '撤回已买' || selected === '撤回完成') setStatus(item, 'pending')
      if (selected === '编辑详情') openItem(item)
      if (selected === '存为偏好') openPreference(itemFields(item))
      if (selected === '缺货，下次再买') setStatus(item, 'deferred')
      if (selected === '已买 · 带回来啦') setStatus(item, 'done', true)
      if (selected === '删除') {
        uni.showModal({
          title: '删除这件物品？',
          content: item.name,
          confirmText: '删除',
          success: ({ confirm }) => { if (confirm) change('remove', { itemId: item.id }).then(ok=>{if(ok&&!shared.value&&!local.value)rules.value=schedule(item,0)}) }
        })
      }
    }
  })
}

function moveItem(item) {
  const targets = kinds.filter(tab => tab.key !== kind.value)
  uni.showActionSheet({
    itemList: targets.map(tab => '移到「' + tab.label + '」'),
    success: async ({ tapIndex }) => {
      const target = targets[tapIndex]
      if (target && await change('move', { itemId: item.id, kind: target.key })) {
        updateRule(item)
        pickKind(target.key)
        uni.showToast({ title: '已移到' + target.label, icon: 'success' })
      }
    }
  })
}

function openItem(item) {
  if (busy.value) return
  if (item.claim === 'other') {
    uni.showModal({
      title: item.name,
      content: [describeItem(item), '其他成员已经认领了这件物品'].filter(Boolean).join('\n'),
      showCancel: false
    })
    return
  }
  editingPreference.value = false
  editing.value = item
  draft.value = { ...itemFields(item), photoPath: '', removePhoto: false }
}

function closeItem() {
  if (!busy.value) editing.value = null
}

async function choosePhoto() {
  const target = editing.value
  const [path] = await choosePhotos()
  if (path && target && target === editing.value) {
    draft.value.photoPath = path
    draft.value.uploadedPhoto = ''
    draft.value.removePhoto = false
  }
}

function removePhoto() {
  draft.value.photoPath = ''
  draft.value.uploadedPhoto = ''
  draft.value.removePhoto = true
}

async function previewPhoto() {
  try {
    const url = draft.value.photoPath || await (shared.value ? getShoppingList : personalList)('photo', { itemId: editing.value.id, listKey: room.value.listKey })
    uni.previewImage({ urls: [url] })
  } catch (failure) {
    uni.showToast({ title: getErrorMessage(failure, '照片暂时无法打开'), icon: 'none' })
  }
}

async function saveItem() {
  if (busy.value) return
  const item = itemFields(draft.value)
  if (!item.name) return
  if (editingPreference.value) {
    if (!item.recipient) return
    if (await change('savePreference', { item, preferenceId: draft.value.preferenceId })) {
      closeItem()
      uni.showToast({ title: '偏好已保存', icon: 'success' })
    }
    return
  }
  const { photoPath, removePhoto } = draft.value
  if (removePhoto) item.photo = ''
  if (photoPath) {
    busy.value = true
    try {
      draft.value.uploadedPhoto ||= await uploadShoppingPhoto(photoPath, room.value.photoFolder)
      if (!draft.value.uploadedPhoto) throw new Error('未取得照片地址')
      item.photo = draft.value.uploadedPhoto
    } catch (failure) {
      uni.showToast({ title: getErrorMessage(failure, '照片上传失败'), icon: 'none' })
      return
    } finally {
      busy.value = false
    }
  }
  if (await change('edit', { itemId: editing.value.id, item })) {updateRule(editing.value);closeItem()}
}

const toast=title=>uni.showToast({title,icon:'none'})
function photoItem(item){
  if(item.rawId || local.value) return {...item,id:item.rawId||item.id,local:true,personal:false,listKey:''}
  return {...item,listKey:room.value.listKey,personal:!shared.value}
}
function thank(item){
  if(item.canThank) change('thank',{itemId:item.id,enabled:!item.thanked,updatedAt:item.updatedAt})
}
function moreOptions(item){
  const actions=['编辑详情','移到其他清单']
  if(kind.value==='buy') actions.push('存为偏好','缺货，下次再买')
  uni.showActionSheet({itemList:actions,success:({tapIndex})=>{
    if(tapIndex===0)openItem(item)
    if(tapIndex===1)moveItem(item)
    if(tapIndex===2)openPreference(itemFields(item))
    if(tapIndex===3)setStatus(item,'deferred')
  }})
}
function saveBoard(next){
  uni.setStorageSync(keyFor('Board'),next)
  board.value=next
}
function pin(item){
  const uid=taskKey(item)
  const pins=item.pinned?board.value.pins.filter(key=>key!==uid):[uid,...board.value.pins]
  saveBoard({...board.value,pins})
}
function setRoutine(item){
  uni.showActionSheet({itemList:['不重复','每天重复','每周重复'],success:({tapIndex})=>{
    rules.value=schedule(item,[0,1,7][tapIndex])
    toast(tapIndex?'完成后到期自动再添加':'已取消重复')
  }})
}
function updateRule(item){
  if(shared.value||local.value)return
  const rule=ruleIndex.value.get(taskKey(item))
  const next=allItems.value.find(i=>i.id===item.id)
  if(rule&&next) rules.value=schedule(next,rule.days)
}
const drag=ref(''),drop=ref('')
let boxes=[]
function startDrag(item){
  if(busy.value)return
  drag.value=item.id
  wx.createSelectorQuery().selectAll('.sortable').boundingClientRect(rects=>{
    if(drag.value===item.id)boxes=rects||[]
  }).exec()
}
function dragMove(e){
  if(!drag.value||!boxes.length)return
  const y=e.touches[0]?.clientY
  const index=boxes.findIndex(r=>y<r.bottom)
  drop.value=storeItems.value[index===-1?boxes.length-1:index]?.id||''
}
function cancelDrag(){drag.value='';drop.value='';boxes=[]}
function endDrag(){
  const list=storeItems.value.slice()
  const start=list.findIndex(i=>i.id===drag.value)
  const end=list.findIndex(i=>i.id===drop.value)
  cancelDrag()
  if(start<0||end<0||start===end)return
  if(list[start].pinned!==list[end].pinned)return toast('置顶和普通事项分别排序')
  list.splice(end,0,list.splice(start,1)[0])
  const ids=list.map(taskKey)
  const moved = new Set(ids)
  saveBoard({...board.value,order:[...ids,...board.value.order.filter(k=>!moved.has(k))]})
}
async function loadClaims(){
  try{
    const teams=await getOverview()
    claims.value=teams.flatMap(t=>t.claims.map(i=>({team:t.teamName,key:t.listKey,uid:t.listKey+i.id,name:i.name,kind:i.kind})))
  }catch{toast('团队认领未同步')}
}
function openClaim(i){uni.redirectTo({url:'/pages/shopping/shopping?key='+i.key+'&kind='+i.kind})}
const sharing=ref(null)
async function share(item){
  if(shared.value||busy.value)return
  try{
    const teams=(await getOverview()).filter(t=>!t.archived)
    if(!teams.length)return toast('请先创建或加入团队')
    sharing.value={teams,item}
  }catch{toast('暂时无法获取团队')}
}
function confirmShare(t){
  if(!sharing.value||busy.value)return
  const item=sharing.value.item
  uni.showModal({title:'分享给「'+t.teamName+'」？',content:'仅复制「'+item.name+'」和分类，所有成员可见。原待办仍为私人，备注、照片和提醒不共享。',confirmText:'分享',success:async({confirm})=>{
    if(!confirm||busy.value)return
    busy.value=true
    try{
      await getShoppingList('add',{listKey:t.listKey,itemId:'share-'+Date.now()+'-'+Math.random().toString(36).slice(2),item:{name:item.name,kind:item.kind||'buy'}})
      sharing.value=null
      toast('已分享给团队')
    }catch(e){toast(getErrorMessage(e,'分享失败'))}finally{busy.value=false}
  }})
}

function goMenu() {
  uni.redirectTo({ url: '/pages/library/library' })
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  padding: 124rpx 32rpx calc(180rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  background:
    radial-gradient(circle at 82% 0%, rgba(255, 214, 10, 0.16), transparent 34%),
    linear-gradient(180deg, #FAF9F4 0%, #F7F6F1 52%, #F2F2ED 100%);
}

.brand {
  display: block;
  font-size: 24rpx;
  font-weight: 800;
  color: #A85F00;
  margin-bottom: 16rpx;
  line-height: 1.45;
}

.title {
  display: block;
  font-size: 58rpx;
  font-weight: 900;
  color: #1D1D1F;
  line-height: 1.22;
}

.scope, .list-heading, .item, .photo-actions, .composer, .shortcuts, .repeat-items {
  display: flex;
  align-items: center;
  gap: 16rpx;
}
.scope, .list-heading { justify-content: space-between; }
.list-options { display: flex; align-items: center; gap: 22rpx; }
.list-heading .list-options .preferences-link {
  min-height: 54rpx;
  padding: 0 16rpx;
  font-size: 23rpx;
  border-radius: 18rpx;
  background: #FFF4D9;
  color: #915400;
}
.preference-list { max-height: 54vh; }
.scope {
  min-height: 66rpx;
  margin: 12rpx 0 6rpx;
  color: #6E6E73;
  font-size: 27rpx;
}
.team-heading { display: flex; align-items: center; min-width: 0; gap: 12rpx; }
.team-heading .title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.scope .quiet { flex-shrink: 0; }
.team-sub { display: block; font-size: 25rpx; color: #757577; margin-bottom: 32rpx; }
.kind-tabs { display: flex; gap: 8rpx; padding: 7rpx; border-radius: 26rpx; background: #F5F4EF; }
.kind-tabs .kind-tab {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  padding: 0;
  height: 70rpx;
  border-radius: 21rpx;
  color: #717172;
  background: transparent;
  font-size: 27rpx;
}
.kind-tabs .kind-tab.selected {
  color: #6B7906;
  background: #FFF;
  box-shadow: 0 4rpx 12rpx rgba(97,81,36,.10);
}
.tab-count { font-size: 21rpx; font-weight: 700; color: #8C8C8F; }
.selected .tab-count { color: #768608; }
.list-actions { margin-top: 16rpx; }
.list-actions + .tools { margin-top: 0; }
.list-actions + .store-group { margin-top: 10rpx; }
.panel {
  margin-bottom: 26rpx;
  padding: 28rpx 30rpx;
  border-radius: 30rpx;
  background: rgba(255, 255, 255, 0.88);
  border: 1px solid rgba(60, 60, 67, 0.10);
  box-shadow: 0 12rpx 30rpx rgba(60, 60, 67, 0.09);
}

.section-title {
  font-size: 34rpx;
  font-weight: 900;
  color: #1D1D1F;
}

.item-name, .item-meta, .store-name, .label { display: block; }
.item-meta { color: #6E6E73; line-height: 1.55; }
button {
  margin: 0;
  line-height: 1.35;
  font-size: 25rpx;
  font-weight: 800;
}
button::after { border: 0; }
.quiet, .primary, .shortcut {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 68rpx;
  box-sizing: border-box;
  padding: 12rpx 20rpx;
  border-radius: 22rpx;
}
.quiet { background: #F4F4F8; color: #525259; }
.scope .quiet, .list-heading .quiet {
  background: transparent;
  color: #A85F00;
  padding: 0;
  min-height: 60rpx;
}
.primary {
  background: #8A9D12;
  color: #fff;
  box-shadow: 0 10rpx 22rpx rgba(138, 157, 18, 0.2);
}
.primary[disabled] { color: #fff; background: #A7B650; box-shadow: none; }
.leave { color: #AD4334; }
.photo-actions, .repeat-items { flex-wrap: wrap; margin-top: 16rpx; }
.field {
  flex: 1;
  min-width: 0;
  min-height: 78rpx;
  padding: 0 22rpx;
  box-sizing: border-box;
  border-radius: 20rpx;
  background: #F4F4F8;
  font-size: 28rpx;
}
.composer {
  margin-top: 20rpx;
  padding: 14rpx;
  border: 1px solid rgba(255, 159, 10, 0.16);
  border-radius: 26rpx;
  background: linear-gradient(135deg, rgba(255, 179, 64, 0.20), rgba(255, 244, 203, 0.78));
}
.quick-input { min-width: 0; flex: 1; min-height: 70rpx; padding-left: 10rpx; font-size: 28rpx; }
.add { min-width: 110rpx; font-size: 26rpx; }
.count {
  padding: 4rpx 14rpx;
  margin-left: 6rpx;
  border-radius: 14rpx;
  color: #617000;
  background: rgba(215, 229, 141, .45);
  font-size: 23rpx;
  vertical-align: middle;
}
.empty { margin: 26rpx 0 4rpx; color: #6E6E73; font-size: 25rpx; text-align: center; }
.store-group { margin-top: 28rpx; }
.store-name { color: #A85F00; font-weight: 800; font-size: 24rpx; }
.item {
  min-height: 94rpx;
  padding: 8rpx 0;
  border-bottom: 1px solid rgba(60,60,67,.09);
  box-sizing: border-box;
}
.item:last-child { border-bottom: 0; }
.checkbox { flex: 0 0 68rpx; height: 72rpx; padding: 0; background: transparent; position: relative; }
.checkbox::before {
  content: '';
  position: absolute;
  top: 14rpx;
  left: 10rpx;
  width: 40rpx;
  height: 40rpx;
  border: 3rpx solid #8A9D12;
  border-radius: 50%;
}
.item-copy { flex: 1; min-width: 0; padding: 8rpx 0; }
.item-name { font-size: 31rpx; font-weight: 800; overflow-wrap: anywhere; }
.item-meta { font-size: 24rpx; margin-top: 4rpx; overflow-wrap: anywhere; }
.sweet, .shortcut-plus { color: #71820D; }
.item-sticker, .quick-sticker {
  flex: none;
  width: 72rpx;
  height: 72rpx;
  filter: drop-shadow(0 4rpx 5rpx rgba(78,55,12,.13));
}
.quick-sticker { width: 58rpx; height: 58rpx; margin-left: 6rpx; }
.item { gap: 10rpx; }
.surprise-link {
  background: transparent;
  color: #A85F00;
  font-size: 25rpx;
  line-height: 64rpx;
  margin: 14rpx auto -10rpx;
  padding: 0 26rpx;
}
.drag-tip{font-size:21rpx;margin:0 0 14rpx;color:#878579}.handle{font-size:32rpx;color:#9c9b91;padding:22rpx 8rpx 22rpx 0}
.dragging{background:#fff3d4}
.target{box-shadow:inset 0 -4rpx #899618}
.love{background:#fff0e8;color:#b45643;font-size:22rpx;padding:12rpx 14rpx;border-radius:20rpx}
.memory-bar {
  display: flex;
  align-items: center;
  gap: 14rpx;
  position: fixed;
  bottom: calc(152rpx + env(safe-area-inset-bottom));
  left: 24rpx;
  right: 24rpx;
  z-index: 910;
  background: #FFFAE9;
  border: 1px solid #FFE5AC;
  border-radius: 32rpx;
  box-shadow: 0 14rpx 50rpx rgba(72,53,21,.17);
  padding: 14rpx 20rpx;
}
.memory-title, .memory-name { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.memory-title { color: #875000; font-size: 26rpx; font-weight: 800; }
.memory-name { color: #766A56; font-size: 23rpx; margin-top: 3rpx; }
.memory-bar button { font-size: 24rpx; padding: 12rpx 18rpx; }
.memory-bar .quiet { padding: 10rpx; background: none; }
.more { font-size: 30rpx; letter-spacing: 2rpx; color: #85858C; flex: 0 0 58rpx; padding: 0; background: transparent; }
.tools, .reminder-link, .favorite, .date-row, .date-value {
  display: flex;
  align-items: center;
}
.tools, .date-value { justify-content: space-between; }
.tools { margin: 14rpx 0 0; }
.tools + .store-group { margin-top: 16rpx; }
.mine-filter, .reminder-link, .expand {
  background: transparent;
  color: #6E6E73;
  font-size: 24rpx;
  line-height: 64rpx;
  padding: 0;
}
.mine-filter.active { color: #657600; }
.reminder-link { gap: 12rpx; color: #995800; }
.reminder-link[disabled] { color: #96969B; background: transparent; }
.clock-icon {
  width: 25rpx;
  height: 25rpx;
  border: 3rpx solid currentColor;
  border-radius: 50%;
  position: relative;
}
.clock-icon::after {
  position: absolute;
  content: '';
  left: 11rpx;
  top: 4rpx;
  width: 6rpx;
  height: 8rpx;
  border-left: 3rpx solid currentColor;
  border-bottom: 3rpx solid currentColor;
}
.claim {
  flex: none;
  font-size: 23rpx;
  color: #617000;
  background: #F1F6D8;
  border-radius: 18rpx;
  padding: 0 18rpx;
  min-width: 128rpx;
  line-height: 64rpx;
  box-sizing: border-box;
}
.claim.mine { background: #798C0A; color: #fff; }
.claim.other[disabled] { color: #737379; background: #F4F4F7; }
.checkbox[disabled] { opacity: .4; background: transparent; }
.favorite {
  gap: 20rpx;
  border-top: 1px solid #EFEFEF;
  padding: 18rpx 0;
}
.favorite:last-child { padding-bottom: 0; }
.favorites .list-heading { margin-bottom: 10rpx; }
.favorite .item-meta {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.initial, .favorite-add {
  flex: none;
  display: flex;
  justify-content: center;
  align-items: center;
  width: 74rpx;
  height: 74rpx;
  padding: 0;
  border-radius: 50%;
  color: #8C540B;
  font-size: 30rpx;
  font-weight: 800;
  background: linear-gradient(140deg, #FFF2CC, #F3F5CC);
}
.favorite:nth-child(odd) .initial { background: #EEF4DD; color: #5C7410; }
.favorite-add {
  width: 64rpx;
  height: 64rpx;
  color: #687900;
  background: #F2F6DF;
  font-size: 36rpx;
}
.date-row { gap: 16rpx; margin-bottom: 14rpx; }
.date-row picker { flex: 1; }
.date-value { padding: 24rpx; border-radius: 20rpx; background: #F4F4F8; font-size: 28rpx; font-weight: 700; }
.date-value text { color: #909098; }
.sheet > .expand { width: 100%; text-align: center; }
.privacy, .sheet .expand { margin-top: 18rpx; }
.sheet .leave { color: #AD4334; }
.shortcuts { flex-wrap: wrap; margin-top: 18rpx; }
.shortcut {
  width: calc(50% - 8rpx);
  padding: 16rpx 12rpx;
  gap: 8rpx;
  text-align: left;
  background: #F5F5F8;
  color: #1D1D1F;
}
.shortcut-image { flex: none; width: 62rpx; height: 82rpx; }
.shortcut-copy { flex: 1; min-width: 0; overflow-wrap: anywhere; }
.repeat-item { max-width: 100%; overflow-wrap: anywhere; text-align: left; }
.overlay {
  position: fixed;
  z-index: 1000;
  top: 0;
  bottom: 0;
  left: 0;
  right: 0;
  background: rgba(29,29,31,.38);
  display: flex;
  align-items: flex-end;
}
.sheet {
  width: 100%;
  box-sizing: border-box;
  max-height: 83vh;
  overflow: auto;
  padding: 30rpx 32rpx calc(28rpx + env(safe-area-inset-bottom));
  border-radius: 36rpx 36rpx 0 0;
  background: #fff;
}
.sheet > .primary { margin-top: 24rpx; }
.label { font-size: 26rpx; margin: 20rpx 0 10rpx; font-weight: 800; }
.selected { background: #8A9D12; color: white; }
.sync-message { margin-bottom: 22rpx; font-size: 25rpx; color: #A85F00; }
</style>
