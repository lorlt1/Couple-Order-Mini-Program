<template>
  <scroll-view class="page" scroll-y>
    <view class="back" @tap="back">‹ {{ origin==='teams' ? '团队' : origin==='home' ? '首页' : '我的' }}</view>
    <view class="hero" @click="openTodayDetail">
      <text class="hero-title">今天</text>
      <text class="hero-date">{{ todayText }}</text>

    </view>

    <view class="scopes">
      <picker mode="selector" :range="choices" range-key="title" @change="chooseScope">
        <view class="scope">{{teamName || (sharedListKey ? '团队记录' : '我的记录')}}　⌄</view>
      </picker>
      <view class="scope history" @tap="openHistory">{{sharedListKey ? '全部回忆' : '历史点单'}} ›</view>
    </view>
    <view v-if="loadError" class="load-error" @tap="loadRecords">{{ loadError }} · 点此重试</view>
    <view class="calendar-card">
      <view class="week-row">
        <text v-for="day in weekDays" :key="day" class="week-day">{{ day }}</text>
      </view>
      <view class="calendar-grid">
        <view
          v-for="cell in calendarCells"
          :key="cell.key"
          class="calendar-cell"
          :class="{ blank: !cell.day, today: cell.isToday, has: cell.items.length, purchased: cell.hasPurchase }"
          @click="openDayDetail(cell)"
        >
          <template v-if="cell.day">
            <text class="day-num">{{ cell.day }}</text>
            <view class="day-drink" v-if="cell.items.length">
              <image
                v-if="cell.cover"
                class="day-image"
                :src="cell.cover"
                mode="aspectFit"
              />
              <text class="day-fallback" v-else>{{ fallbackText(cell.items[0]) }}</text>
              <text class="day-badge" v-if="cell.totalCount > 1">{{ cell.totalCount }}</text>
            </view>
          </template>
        </view>
      </view>
    </view>

    <view class="month-card" @click="openMonthDetail">
      <view>
        <text class="month-label">本月</text>
        <view class="month-count-row">
          <text class="month-count">{{isLoading && !monthTotalCount ? '…' : monthTotalCount}}</text>
          <text class="month-unit">件</text>
        </view>
        <text v-if="monthPurchases.length" class="month-sub">{{ monthOrders.length ? '历史点单 ' + (monthTotalCount-monthPurchases.length) + ' 件 · ' : '' }}{{ completionText(monthPurchases) }}</text>
        <text v-else class="month-sub">{{ monthBrandCount }} 种类</text>
      </view>
      <view class="month-images" v-if="monthPreviewItems.length">
        <image
          v-for="(item, index) in monthPreviewItems"
          :key="`${item.name}-${index}`"
          class="month-image"
          :src="item.imageUrl"
          mode="aspectFit"
        />
      </view>
      <text class="month-empty" v-else-if="!monthItems.length">{{ isLoading ? '正在加载…' : '还没有记录' }}</text>
      <view v-if="monthPurchases.length" class="recent-purchase">
        <text class="purchase-label">{{ buyerLabel(monthPurchases[0]) }}</text>
        <text class="purchase-name">{{ monthPurchases[0].name }}</text>
        <text class="purchase-more">›</text>
      </view>
      <text v-if="monthMemory" class="month-memory">{{ monthMemory }}</text>
      <view class="gallery-entry" @tap.stop="openGallery">
        <view class="gallery-thumbs">
          <image v-for="photo in galleryPreview" :key="photo.id" class="gallery-thumb" mode="aspectFit" :src="photo.imageUrl" />
        </view>
        <text>{{ sharedListKey ? '团队贴纸册' : '我的贴纸册' }} ›</text>
      </view>
    </view>

    <view class="rank-card">
      <view class="panel-head">
        <text class="panel-title">常用排行</text>
        <text class="panel-sub">本月</text>
      </view>
      <view class="rank-list" v-if="drinkRank.length">
        <view class="rank-item" v-for="(item, index) in drinkRank" :key="item.name">
          <text class="rank-no">{{ index + 1 }}</text>
          <view class="rank-main">
            <text class="rank-name">{{ item.name }}</text>
            <view class="rank-track">
              <view class="rank-fill" :style="{ width: item.percent + '%' }"></view>
            </view>
          </view>
          <text class="rank-count">{{ item.count }}件</text>
        </view>
      </view>
      <view class="empty-mini" v-else>完成事项后，就能看到本月的常用物品。</view>
    </view>

    <view class="bottom-space"></view>
    <BottomNav active="records" :parent="origin" />

    <view class="detail-overlay" v-if="showDetail" @click="closeDetail">
      <view class="detail-panel" @click.stop>
        <view class="detail-head">
          <view>
            <text class="detail-title">{{ detailTitle }}</text>
            <text v-if="detailPurchases" class="detail-sub">{{ detailTotalCount > detailPurchases ? '历史点单 ' + (detailTotalCount-detailPurchases) + ' 件 · ' : '' }}{{ completionText(detailItems) }}</text>
            <text v-else class="detail-sub">{{ detailTotalCount }} 件 · {{ detailBrandCount }} 种类</text>
          </view>
          <text class="detail-close" @click="closeDetail">×</text>
        </view>

        <scroll-view class="detail-scroll" scroll-y>
          <view class="detail-grid" v-if="detailItems.length">
            <view class="detail-card" v-for="(item, index) in detailItems" :key="`${item.name}-${item.createdAt}-${index}`">
              <view class="detail-image-wrap" @tap="previewSticker(item)">
                <image
                  v-if="item.imageUrl" lazy-load
                  class="detail-image"
                  :src="item.imageUrl"
                  mode="aspectFit"
                />
                <text class="detail-fallback" v-else>{{ fallbackText(item) }}</text>
                <text class="detail-count" v-if="item.count > 1">×{{ item.count }}</text>
              </view>
              <text v-if="item.purchase" class="purchase-label">{{ buyerLabel(item) }}{{item.thankCount ? ' · ♥ '+item.thankCount : ''}}</text>
              <text class="detail-name" :class="{ 'purchase-name': item.purchase }">{{ item.name }}</text>
              <text v-if="item.recipient || item.surprise" class="dedication">{{ item.recipient ? '给' + item.recipient : '顺路带的小惊喜' }} ♡</text>
              <text class="detail-time">{{ formatItemTime(item.createdAt) }}</text>
              <text v-if="item.surprise && item.note" class="dedication">{{item.note}}</text>
              <button v-if="!archived && item.purchase && item.id && !item.hasSticker" class="photo-link" @tap="photoTarget=item">＋ 补张照片</button>
            </view>
          </view>
          <view class="detail-empty" v-else>这天还没有记录</view>
        </scroll-view>
      </view>
    </view>
  </scroll-view>
  <StickerAlbum v-if="showGallery" :from-records="true" :items="gallery" :team="!!sharedListKey" :archived="archived"
    :loading="isLoading" @close="showGallery=false" @removed="photoRemoved"/>
  <StickerCamera v-if="photoTarget" :item="photoTarget" @close="photoTarget=null"/>
</template>

<script setup>
import StickerAlbum from '../../components/StickerAlbum.vue'
import StickerCamera from '../../components/StickerCamera.vue'
import { computed, ref, shallowRef } from 'vue'
const photoTarget = shallowRef(null)
import { onLoad, onPullDownRefresh, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import BottomNav from '../../components/BottomNav.vue'
import { peekRead, forget } from '../../utils/reads'
import { getSession } from '../../utils/auth'
import { getOverview, personalList, listOrders, getShoppingList, localShoppingList, observeStickers } from '../../utils/menuApi'
import { defaultSticker } from '../../utils/stickers'

const weekDays = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']
const orders = shallowRef([])
const purchases = shallowRef([])
const loadError = ref('')
let loadVersion = 0
const isLoading = ref(false)
const currentDate = ref(new Date())
const showDetail = ref(false)
const detailTitle = ref('今天')
const detailDay = ref(0)
const detailItems = computed(() => detailDay.value === -1 ? (sharedListKey.value ? purchases.value : flattenItems(orders.value.filter(o=>o.status!=='cancelled'))) : detailDay.value ? dayItemsMap.value[detailDay.value] || [] : monthItems.value)
const sharedListKey = ref('')
const teamName = ref('')
const showGallery = ref(false)
const choices = ref([{title:'我的记录',key:''}])
const archived = ref(false)
const gallery = computed(() => purchases.value.filter(item => item.realPhoto))
const galleryPreview = computed(() => gallery.value.slice(0,3))
function openGallery() { showGallery.value=true }
function openHistory() {
  detailDay.value=-1
  detailTitle.value=sharedListKey.value ? '全部回忆' : '历史点单'
  showDetail.value=true
}
const origin=ref('mine')
function back(){ uni.redirectTo({url:'/pages/'+origin.value+'/'+origin.value}) }
onLoad(query=>{
  origin.value=query?.from==='home' ? 'home' : query?.key ? 'teams' : 'mine'
  sharedListKey.value=query?.key || ''
  if(query?.gallery==='1') openGallery()
})
function chooseScope(e) {
  const choice=choices.value[e.detail.value]
  if (!choice || choice.key===sharedListKey.value) return
  closeDetail()
  showGallery.value=false
  teamName.value=choice.title
  sharedListKey.value=choice.key
  purchases.value=[]
  orders.value=[]
  loadRecords()
}
onPullDownRefresh(async()=>{try{await loadRecords(true)}finally{uni.stopPullDownRefresh()}})

function photoRemoved(item) {
  purchases.value = purchases.value.map(row =>
    row.id === item.id && row.local === item.local && row.listKey === item.listKey && row.imageUrl === item.imageUrl
      ? { ...row, realPhoto:false, hasSticker:false, imageUrl:defaultSticker(row.name), canDeletePhoto:false }
      : row)
  loadRecords(true)
}

function previewSticker(item) {
  if (item.realPhoto) uni.previewImage({ urls: [item.imageUrl] })
}

onShow(() => {
  observeStickers(loadRecords, true)
  return loadRecords()
})
onHide(() => observeStickers(loadRecords, false))
onUnload(() => observeStickers(loadRecords, false))

async function loadRecords(fresh=false) {
  const version = ++loadVersion
  const session = getSession()
  if (!session) {
    uni.reLaunch({ url: '/pages/index/index' })
    return
  }

  currentDate.value = new Date()
  isLoading.value = true
  loadError.value = ''
  const errors = []
  const key = sharedListKey.value
  getOverview(fresh===true).then(teams=>{
    if (version===loadVersion) choices.value=[{title:'我的记录',key:''},...teams.map(t=>({title:t.teamName+(t.archived?' · 已归档':''),key:t.listKey}))]
  }).catch(()=>{})
  const local=key ? [] : purchaseItems(localShoppingList())
  const merge=list=>[...purchaseItems(list),...local].sort((a,b)=>b.createdAt-a.createdAt)
  if (!key) {
    if (fresh===true) forget('orders')
    orders.value=peekRead('orders')||orders.value
    const cached=peekRead('personal')
    if (cached || !purchases.value.length) purchases.value=merge(cached)
  }
  const history=key ? null : listOrders().then(menu=>{if(version===loadVersion)orders.value=menu}).catch(()=>errors.push('历史点单'))
  const records=(key ? getShoppingList('get',{listKey:key,includeHistory:true,withStickers:true},fresh===true) : personalList('get',{},fresh===true)).then(list=>{
    if(version!==loadVersion)return
    teamName.value=key ? list?.teamName || '团队记录' : ''
    archived.value=Boolean(list?.archived)
    if(list?.galleryUnavailable)errors.push('贴纸')
    purchases.value=merge(list)
  }).catch(()=>errors.push('清单'))
  await Promise.all([history,records])
  if(version!==loadVersion)return
  if (errors.length) loadError.value = errors.join('、') + '记录加载失败'
  isLoading.value = false
}

function purchaseItems(list) {
  if (!list) return []
  const completed = list.items.filter(item => item.status === 'done')
  const pictures = new Map((list.gallery || []).map(item => [item.id, item]))
  return [...completed, ...(list.archivedPurchases || [])].map(item => ({
    purchase: true,
    kind: item.kind || 'buy',
    id: item.id || '',
    listKey: list.listKey || '',
    hasSticker: Boolean(item.hasSticker || item.sticker),
    realPhoto: pictures.has(item.id),
    canDeletePhoto: Boolean(list.local || pictures.get(item.id)?.canDelete),
    photoKey: pictures.get(item.id)?.photoKey,
    imageUrl: pictures.get(item.id)?.imageUrl || defaultSticker(item.name),
    recipient: cleanText(item.recipient, 12),
    surprise: Boolean(item.surprise),
    thankCount:item.thankCount||0,
    personal: Boolean(list.personal),
    note: item.note || '',
    local: Boolean(list.local),
    buyerName: cleanText(item.buyerName, 12),
    name: cleanText(item.name, 40) || '未命名',
    brand: cleanText(item.brand, 20),
    count: 1,
    updatedAt: item.updatedAt,
    createdAt: Number(item.updatedAt || 0)
  }))
}

function buyerLabel(item) {
  const verb = item.kind === 'bring' ? '带上了' : item.kind === 'need' ? '备好了' : '买了'
  const prefix = item.local ? '本机 · ' : ''
  return prefix + (item.buyerName ? item.buyerName + ' ' + verb : '未记录成员')
}

function completionText(items) {
  const records = items.filter(item => item.purchase)
  const bought = records.filter(item => item.kind === 'buy').length
  return [bought && '买到 ' + bought + ' 件', records.length > bought && '备齐 ' + (records.length - bought) + ' 件'].filter(Boolean).join(' · ')
}

const todayText = computed(() => {
  const date = currentDate.value
  return `${weekDays[date.getDay()]}，${date.getMonth() + 1}月${date.getDate()}日，${date.getFullYear()}`
})

const monthStart = computed(() => {
  const date = currentDate.value
  return new Date(date.getFullYear(), date.getMonth(), 1)
})

const monthEnd = computed(() => {
  const date = currentDate.value
  return new Date(date.getFullYear(), date.getMonth() + 1, 1)
})

const validMonthOrders = computed(() => {
  const start = monthStart.value.getTime()
  const end = monthEnd.value.getTime()
  return orders.value.filter(order => {
    const createdAt = Number(order.createdAt || 0)
    return order.status !== 'cancelled' && createdAt >= start && createdAt < end
  })
})

const monthOrders = computed(() => flattenItems(validMonthOrders.value))
const monthPurchases = computed(() => purchases.value.filter(item =>
  item.createdAt >= monthStart.value.getTime() && item.createdAt < monthEnd.value.getTime()
))
const monthItems = computed(() => [...monthOrders.value, ...monthPurchases.value])
const monthMemory = computed(() => {
  const items = monthPurchases.value.filter(item => item.kind === 'buy')
  if (!items.length) return ''
  const month = '一 二 三 四 五 六 七 八 九 十 十一 十二'.split(' ')[currentDate.value.getMonth()]
  const subject = sharedListKey.value ? '我们一起买了' : '记下了'
  const gifts = items.filter(item => item.surprise || item.recipient).length
  return month + '月，' + subject + items.length + ' 件东西。' +
    (gifts ? '其中有 ' + gifts + ' 件，是特意带的。♡' : '平常的小事，也值得记住。')
})

function photoPriority(item) {
  if (item.realPhoto) return 3
  if (!item.purchase && item.imageUrl) return 2
  return item.imageUrl ? 1 : 0
}

function byPhoto(a, b) {
  return photoPriority(b) - photoPriority(a) || b.createdAt - a.createdAt
}
const monthTotalCount = computed(() => monthItems.value.reduce((sum, item) => sum + item.count, 0))
const monthBrandCount = computed(() => {
  const brands = new Set(monthItems.value.map(item => normalizeBrand(item.brand)).filter(Boolean))
  return brands.size
})

const monthPreviewItems = computed(() => {
  const result = []
  for (const item of monthItems.value) {
    if (!item.imageUrl) continue
    if (result.length === 3 && byPhoto(item, result[2]) >= 0) continue
    result.push(item)
    if (item.count > 1) result.push(item)
    result.sort(byPhoto)
    if (result.length > 3) result.length = 3
  }
  return result
})

const dayItemsMap = computed(() => {
  const map = {}
  monthItems.value.forEach(item => {
    const date = new Date(item.createdAt)
    const day = date.getDate()
    if (!map[day]) map[day] = []
    map[day].push(item)
  })
  return map
})

const calendarCells = computed(() => {
  const date = currentDate.value
  const year = date.getFullYear()
  const month = date.getMonth()
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const firstWeekday = new Date(year, month, 1).getDay()
  const cells = []

  for (let i = 0; i < firstWeekday; i += 1) {
    cells.push({ key: `blank-${i}`, day: 0, items: [], totalCount: 0, isToday: false })
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const items = dayItemsMap.value[day] || []
    cells.push({
      key: `day-${day}`,
      day,
      items,
      cover: items.reduce((top, item) => !top || byPhoto(item, top) < 0 ? item : top, null)?.imageUrl || '',
      hasPurchase: items.some(item => item.purchase),
      totalCount: items.reduce((sum, item) => sum + item.count, 0),
      isToday: day === date.getDate()
    })
  }

  return cells
})

const drinkRank = computed(() => {
  const map = monthItems.value.reduce((result, item) => {
    const name = item.name || '未命名'
    result[name] = (result[name] || 0) + item.count
    return result
  }, {})
  const list = Object.entries(map)
    .map(([name, count]) => ({ name, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 5)
  const max = list[0]?.count || 1
  return list.map(item => ({
    ...item,
    percent: Math.max(16, Math.round((item.count / max) * 100))
  }))
})

function flattenItems(orderList) {
  return orderList.flatMap(order => {
    return normalizeItems(order.items).map(item => ({
      name: cleanText(item.name, 24) || '未命名',
      brand: cleanText(item.brand, 16),
      imageUrl: cleanText(item.imageUrl, 300),
      count: safeCount(item.count),
      createdAt: Number(order.createdAt || 0)
    }))
  })
}

function normalizeItems(value) {
  if (Array.isArray(value)) return value.filter(item => item && typeof item === 'object')
  if (value && typeof value === 'object') return [value]
  return []
}

function cleanText(value, maxLength) {
  if (value == null) return ''
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return String(value).trim().slice(0, maxLength)
  }
  if (typeof value === 'object') {
    const nested = value.name || value.text || value.value || value.title || ''
    return cleanText(nested, maxLength)
  }
  return ''
}

function safeCount(value) {
  const count = Number(
    typeof value === 'object' && value
      ? value.count || value.value || value.quantity
      : value
  )
  return Number.isFinite(count) && count > 0 ? Math.max(1, Math.round(count)) : 1
}

function normalizeBrand(value) {
  const text = cleanText(value, 16)
  return text && text !== '自定义' ? text : ''
}

function fallbackText(item) {
  return cleanText(item?.brand, 2) || cleanText(item?.name, 2) || '饮'
}

const detailTotalCount = computed(() => detailItems.value.reduce((sum, item) => sum + item.count, 0))
const detailPurchases = computed(() => detailItems.value.filter(item => item.purchase).length)
const detailBrandCount = computed(() => {
  const brands = new Set(detailItems.value.map(item => normalizeBrand(item.brand)).filter(Boolean))
  return brands.size
})

function openTodayDetail() {
  detailTitle.value = '今天'
  detailDay.value = currentDate.value.getDate()
  showDetail.value = true
}

function openMonthDetail() {
  detailTitle.value = '本月'
  detailDay.value = 0
  showDetail.value = true
}

function openDayDetail(cell) {
  if (!cell || !cell.day || !cell.items.length) return
  detailTitle.value = cell.isToday ? '今天' : `${currentDate.value.getMonth() + 1}月${cell.day}日`
  detailDay.value = cell.day
  showDetail.value = true
}

function closeDetail() {
  showDetail.value = false
  detailDay.value = 0
}

function formatItemTime(timestamp) {
  if (!timestamp) return ''
  const date = new Date(Number(timestamp))
  const hour = String(date.getHours()).padStart(2, '0')
  const minute = String(date.getMinutes()).padStart(2, '0')
  return `${date.getMonth() + 1}月${date.getDate()}日 ${hour}:${minute}`
}

</script>

<style>
page {
  background: #F7F5EF;
}
</style>

<style scoped>
.back{position:absolute;top:calc(var(--status-bar-height) + 26rpx);left:32rpx;z-index:3;font-size:25rpx;color:#895205;font-weight:700;padding:16rpx}
.scopes{display:flex;justify-content:space-between;margin:12rpx 0 20rpx;gap:12rpx}.scope{padding:14rpx 24rpx;border-radius:20rpx;background:#fff3d6;color:#8c580b;font-size:24rpx;font-weight:650}.scope.history{background:white;color:#74756b}
.page {
  min-height: 100vh;
  padding: 96rpx 28rpx 0;
  box-sizing: border-box;
  background:
    radial-gradient(circle at 18% 0%, rgba(255, 255, 255, 0.92), transparent 30%),
    linear-gradient(180deg, #F9F7F0 0%, #F4F0E8 100%);
}

.hero {
  text-align: center;
  margin-bottom: 52rpx;
}

.hero:active,
.month-card:active,
.calendar-cell.has:active {
  opacity: 0.86;
}

.team-caption { display: block; margin-top: 10rpx; font-size: 23rpx; color: #776B57; overflow-wrap: anywhere; }
.hero-title {
  display: block;
  font-size: 54rpx;
  font-weight: 900;
  color: #2B1D1D;
  line-height: 1.2;
}

.hero-date {
  display: block;
  margin-top: 16rpx;
  font-size: 28rpx;
  color: #8A8177;
  font-weight: 700;
}

.calendar-card,
.month-card,
.rank-card {
  border-radius: 34rpx;
  background: rgba(255, 255, 255, 0.86);
  box-shadow: 0 18rpx 46rpx rgba(84, 66, 45, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.70);
}

.calendar-card {
  padding: 32rpx 28rpx 34rpx;
  margin-bottom: 34rpx;
}

.week-row {
  margin-bottom: 26rpx;
  display: flex;
  gap: 14rpx;
}

.week-day {
  width: calc((100% - 84rpx) / 7);
  flex-shrink: 0;
  text-align: center;
  font-size: 23rpx;
  font-weight: 900;
  color: #9A928B;
}

.calendar-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 18rpx 14rpx;
}

.calendar-cell {
  position: relative;
  width: calc((100% - 84rpx) / 7);
  flex-shrink: 0;
  height: 86rpx;
  border-radius: 22rpx;
  background: rgba(239, 238, 232, 0.86);
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: visible;
}

.calendar-cell.blank {
  background: transparent;
}

.calendar-cell.today {
  background: #CE934C;
}

.calendar-cell.has {
  background: rgba(239, 238, 232, 0.96);
}

.day-num {
  font-size: 25rpx;
  font-weight: 800;
  color: #3D2E2B;
}

.calendar-cell.today .day-num {
  color: #fff;
}

.calendar-cell.has .day-num {
  position: absolute;
  top: 4rpx;
  left: 6rpx;
  z-index: 1;
  font-size: 19rpx;
  text-shadow: 0 1rpx 4rpx #FFF;
}
.calendar-cell.has.today .day-num { text-shadow: 0 1rpx 5rpx rgba(0,0,0,.35); }
.calendar-cell.has .day-image { width: 60rpx; height: 60rpx; margin-top: 12rpx; }
.calendar-cell.purchased { background: #EDF2D7; }
.calendar-cell.purchased.today { background: #829511; }
.calendar-cell.purchased::after {
  content: '';
  position: absolute;
  bottom: 6rpx;
  left: 6rpx;
  width: 10rpx;
  height: 10rpx;
  border-radius: 50%;
  background: #819415;
}
.calendar-cell.purchased.today::after { background: white; }
.recent-purchase {
  flex: 0 0 100%;
  min-width: 0;
  display: flex;
  align-items: center;
  gap: 12rpx;
  margin-top: 24rpx;
  padding-top: 20rpx;
  border-top: 1px solid #EEECE6;
  color: #2B1D1D;
  font-size: 26rpx;
  font-weight: 800;
}
.purchase-label, .load-error {
  display: block;
  color: #657600;
  font-size: 24rpx;
  font-weight: 800;
  margin-bottom: 8rpx;
  overflow-wrap: anywhere;
}
.load-error { color: #A85F00; margin-bottom: 18rpx; text-align: center; }
.recent-purchase .purchase-label { max-width: 55%; margin-bottom: 0; }
.purchase-more { color: #9A928B; font-size: 32rpx; }
.recent-purchase .purchase-name {
  flex: 1;
  min-width: 0;
  display: block;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
}

.day-drink {
  position: absolute;
  inset: 4rpx;
  display: flex;
  align-items: center;
  justify-content: center;
}

.day-image {
  width: 92rpx;
  height: 92rpx;
  filter: drop-shadow(0 8rpx 12rpx rgba(84, 66, 45, 0.18));
}

.day-fallback {
  width: 54rpx;
  height: 54rpx;
  border-radius: 18rpx;
  background: #FFF4CB;
  color: #A85F00;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  font-weight: 900;
}

.day-badge {
  position: absolute;
  top: -12rpx;
  right: -10rpx;
  min-width: 34rpx;
  height: 34rpx;
  padding: 0 8rpx;
  border-radius: 999rpx;
  background: #C69A59;
  color: #fff;
  font-size: 20rpx;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.month-card {
  flex-wrap: wrap;
  min-height: 176rpx;
  padding: 30rpx 34rpx;
  margin-bottom: 34rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  box-sizing: border-box;
}

.month-label {
  display: block;
  font-size: 27rpx;
  color: #8A8177;
  font-weight: 900;
}

.month-count-row {
  margin-top: 18rpx;
  display: flex;
  align-items: baseline;
  gap: 12rpx;
}

.month-count {
  font-size: 58rpx;
  color: #2B1D1D;
  font-weight: 900;
  line-height: 1;
}

.month-unit,
.month-sub,
.month-empty {
  font-size: 27rpx;
  color: #8A8177;
  font-weight: 800;
}

.month-sub {
  display: block;
  margin-top: 18rpx;
}

.month-images {
  position: relative;
  width: 230rpx;
  height: 132rpx;
}

.month-image {
  position: absolute;
  width: 118rpx;
  height: 132rpx;
  filter: drop-shadow(0 14rpx 18rpx rgba(84, 66, 45, 0.16));
}

.month-image:nth-child(1) {
  right: 92rpx;
  transform: rotate(-8deg);
}

.month-image:nth-child(2) {
  right: 46rpx;
  transform: rotate(5deg);
}

.month-image:nth-child(3) {
  right: 0;
  transform: rotate(9deg);
}

.rank-card {
  padding: 30rpx;
  margin-bottom: 30rpx;
}

.panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 24rpx;
}

.panel-title {
  font-size: 30rpx;
  font-weight: 900;
  color: #2B1D1D;
}

.panel-sub {
  font-size: 23rpx;
  color: #9A928B;
  font-weight: 900;
}

.rank-list {
  display: flex;
  flex-direction: column;
  gap: 20rpx;
}

.rank-item {
  display: flex;
  align-items: center;
  gap: 16rpx;
}

.rank-no {
  width: 46rpx;
  height: 46rpx;
  border-radius: 16rpx;
  background: #F2E9DA;
  color: #A85F00;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22rpx;
  font-weight: 900;
}

.rank-main {
  min-width: 0;
  flex: 1;
}

.rank-name {
  display: block;
  font-size: 26rpx;
  font-weight: 900;
  color: #2B1D1D;
  margin-bottom: 10rpx;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.rank-track {
  height: 12rpx;
  border-radius: 12rpx;
  background: rgba(239, 238, 232, 0.94);
  overflow: hidden;
}

.rank-fill {
  height: 100%;
  border-radius: 12rpx;
  background: #CE934C;
}

.rank-count {
  width: 74rpx;
  text-align: right;
  font-size: 23rpx;
  color: #8A8177;
  font-weight: 900;
}

.empty-mini {
  min-height: 116rpx;
  border-radius: 24rpx;
  background: rgba(239, 238, 232, 0.72);
  color: #9A928B;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 0 24rpx;
  box-sizing: border-box;
  font-size: 24rpx;
  font-weight: 900;
}

.bottom-space {
  height: calc(190rpx + env(safe-area-inset-bottom));
}

.detail-overlay {
  position: fixed;
  inset: 0;
  z-index: 980;
  background: rgba(29, 29, 31, 0.28);
  display: flex;
  align-items: flex-end;
}

.detail-panel {
  width: 100%;
  max-height: 82vh;
  min-height: 62vh;
  border-radius: 42rpx 42rpx 0 0;
  background:
    radial-gradient(circle at 18% 0%, rgba(255, 255, 255, 0.94), transparent 32%),
    linear-gradient(180deg, #FBFAF5 0%, #F4F0E8 100%);
  padding: 44rpx 28rpx calc(34rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
}

.detail-head {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  position: relative;
  margin-bottom: 34rpx;
  text-align: center;
}

.detail-title {
  display: block;
  font-size: 38rpx;
  font-weight: 900;
  color: #2B1D1D;
  line-height: 1.3;
}

.detail-sub {
  display: block;
  margin-top: 16rpx;
  font-size: 25rpx;
  color: #9A928B;
  font-weight: 800;
}

.detail-close {
  position: absolute;
  right: 0;
  top: -8rpx;
  width: 66rpx;
  height: 66rpx;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.86);
  color: #8A8177;
  border: 1px solid rgba(60, 60, 67, 0.10);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 54rpx;
  line-height: 1;
}

.detail-scroll {
  max-height: 54vh;
}

.detail-grid {
  display: flex;
  flex-wrap: wrap;
  gap: 22rpx;
  padding-bottom: 18rpx;
}

.detail-card {
  width: calc((100% - 22rpx) / 2);
  flex-shrink: 0;
  min-height: 308rpx;
  border-radius: 30rpx;
  background: rgba(255, 255, 255, 0.88);
  box-shadow: 0 16rpx 38rpx rgba(84, 66, 45, 0.08);
  border: 1px solid rgba(255, 255, 255, 0.72);
  padding: 22rpx 18rpx 20rpx;
  box-sizing: border-box;
  text-align: center;
}

.detail-image-wrap {
  position: relative;
  height: 150rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  margin-bottom: 18rpx;
}

.detail-image {
  width: 144rpx;
  height: 144rpx;
  filter: drop-shadow(0 12rpx 18rpx rgba(84, 66, 45, 0.12));
}

.detail-fallback {
  width: 112rpx;
  height: 112rpx;
  border-radius: 34rpx;
  background: #FFF4CB;
  color: #A85F00;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 34rpx;
  font-weight: 900;
}

.detail-count {
  position: absolute;
  right: 12rpx;
  top: 0;
  min-width: 42rpx;
  height: 42rpx;
  padding: 0 10rpx;
  border-radius: 999rpx;
  background: #C69A59;
  color: #fff;
  font-size: 22rpx;
  font-weight: 900;
  display: flex;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
}

.detail-name {
  display: block;
  font-size: 28rpx;
  font-weight: 900;
  color: #2B1D1D;
  line-height: 1.35;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.detail-name.purchase-name { white-space: normal; overflow-wrap: anywhere; }

.detail-time {
  display: block;
  margin-top: 14rpx;
  font-size: 24rpx;
  color: #8A8177;
  font-weight: 700;
}

.month-memory {
  width: 100%;
  font-size: 25rpx;
  color: #78634A;
  line-height: 1.65;
  margin-top: 22rpx;
}
.gallery-entry {
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: 100%;
  padding: 18rpx 0 0;
  margin-top: 18rpx;
  min-height: 54rpx;
  border-top: 1px solid rgba(95,70,42,.09);
  font-size: 26rpx;
  color: #995800;
  font-weight: 800;
}
.gallery-thumbs { display: flex; gap: 12rpx; }
.gallery-thumb { width: 58rpx; height: 58rpx; filter: drop-shadow(0 4rpx 5rpx rgba(67,51,21,.14)); }
.dedication { display: block; color: #9D5D16; font-size: 24rpx; margin-top: 6rpx; overflow-wrap: anywhere; }
.photo-link {
  padding: 0 22rpx;
  margin: 16rpx auto 0;
  width: fit-content;
  line-height: 60rpx;
  font-size: 24rpx;
  font-weight: 700;
  border-radius: 20rpx;
  color: #7C540D;
  background: #FFF3D3;
}
.photo-link::after { border: none; }
.switch-gallery { margin: 0 auto 24rpx; }
.detail-empty {
  height: 240rpx;
  border-radius: 28rpx;
  background: rgba(255, 255, 255, 0.72);
  color: #9A928B;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 26rpx;
  font-weight: 900;
}
</style>
