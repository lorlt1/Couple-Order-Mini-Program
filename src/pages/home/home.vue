<template>
  <view class="page">
    <text class="brand">Corn's Menu</text>
    <view class="title">{{ greeting }}</view>
    <view class="sub" @tap="weatherMenu">{{ dateText }}　·　{{ pending.length ? '还有 ' + pending.length + ' 件待办' : completeToday ? '今天的事情都搞定啦' : '记下今天的小事' }}</view>
    <view class="profile card">
      <image v-if="avatar" class="avatar" mode="aspectFill" :src="avatar" @tap="profileOpen=true"/>
      <view v-else class="avatar" @tap="profileOpen=true">{{ account.slice(0, 1) }}</view>
      <view class="grow">
        <view class="row"><text class="name">{{ account }}</text><text class="level">S{{ level }}</text></view>
        <view class="track"><view :style="{width: progress + '%'}" /></view>
        <view class="small">今天完成 {{ completeToday }} / {{ completeToday + pending.length }} 件</view>
      </view>
      <button class="primary pack" @tap="openTemplates">出门检查</button>
    </view>
    <view v-if="error" class="warning" @tap="load(true)">{{ error }} · 点击刷新</view>
    <view class="card tasks">
      <view class="row between">
        <view class="heading">今天的安排</view>
        <view class="row"><text class="link" @tap="details">查看全部 ›</text><button class="plus" @tap="add" aria-label="快速添加">＋</button></view>
      </view>
      <view v-if="!visible.length" class="empty">{{ loading ? '正在整理待办…' : '这里暂时没有待办' }}</view>
      <view v-for="item in visible" :key="item.uid" class="task">
        <image class="sticker" mode="aspectFit" :src="picture(item)" @tap="actions(item)" />
        <view class="grow" @tap="actions(item)">
          <view class="item-title">{{ item.name }}</view>
          <view class="small" :class="{shared:item.teamKey}">{{ item.teamKey ? item.source + ' · 我已认领' : labels[item.kind] + (item.local ? ' · 本机' : '') }}{{ item.note ? ' · ' + item.note : '' }}</view>
        </view>
        <button class="more" @tap="actions(item)">···</button>
        <button class="check" :disabled="busy" @tap="finish(item)" aria-label="标记完成" />
      </view>
      <view v-if="notice" class="saved row">
        <text class="grow">{{notice.source || '已完成'}} · {{ notice.name }}</text>
        <text class="link" @tap="undo">撤销</text><text class="link" @tap="takePhoto">拍照留念</text><text class="close" @tap="notice=null">×</text>
      </view>
    </view>
    <view v-if="upcoming.length" class="card upcoming">
      <view class="heading">即将到来</view>
      <view class="row event" v-for="t in upcoming" :key="t.listKey" @tap="go('/pages/shopping/shopping?key='+t.listKey)">
        <text class="outing">{{icons[t.icon]}}</text><text class="grow item-title">{{t.teamName}}</text><text class="link">{{countdown(t.eventDate)}} ›</text>
      </view>
    </view>
    <view class="card activity">
      <view class="row between"><view class="heading">最近动态</view><text class="link" @tap="go('/pages/stats/stats?from=home')">查看记录 ›</text></view>
      <view v-if="!recent.length" class="empty">完成第一件小事，留下今天的记忆。</view>
      <view v-for="item in recent" :key="item.uid" class="event row" @tap="openRecord(item)">
        <image class="sticker" mode="aspectFit" :src="picture(item)" />
        <view class="grow">
          <view class="item-title">{{ item.buyerName || '我' }}{{ item.surprise ? '给' + (item.recipient || '大家') + '带了' : verbs[item.kind] || '完成了' }}{{ item.name }}</view>
          <view class="small">{{ item.source || '仅自己可见' }} · {{ stamp(item.updatedAt) }}</view>
          <view v-if="item.surprise && item.note" class="time">♡ {{ item.note }}</view>
        </view>
      </view>
    </view>
    <BottomNav active="home"/>
    <WechatProfile v-if="profileOpen" @close="closeProfile"/>
    <view v-if="panel" class="mask" @tap="close">
      <view class="sheet" @tap.stop>
        <view class="row between"><text class="heading">{{ panelTitle }}</text><text class="close" @tap="close">×</text></view>
        <template v-if="panel === 'new' || panel === 'edit'">
          <view v-if="panel === 'new'" class="tabs">
            <button v-for="tab in types" :key="tab.key" class="tab" :class="{active: draft.kind===tab.key}" @tap="draft.kind=tab.key">{{ tab.label }}</button>
          </view>
          <view class="field row"><image class="mini" :src="picture(draft)" mode="aspectFit"/><input :focus="panel==='new'" confirm-type="done" @confirm="save" v-model="draft.name" class="grow" maxlength="40" placeholder="例如，蓝牙耳机"/></view>
          <input v-model="draft.note" class="field" maxlength="70" placeholder="备注（选填）"/>
          <view class="help">{{ draft.local ? '只保存到这台设备' : '只保存到你的个人清单' }}</view>
          <button class="primary" :disabled="busy || !draft.name.trim()" @tap="save">保存</button>
        </template>
        <template v-else-if="panel === 'remind'">
          <view class="tip">{{ draft.name }} · 仅预览微信提醒</view>
          <view class="row">
            <picker mode="date" class="grow" :start="today" :value="day" @change="day=$event.detail.value"><view class="field">{{day}}　⌄</view></picker>
            <picker mode="time" class="grow" :value="time" @change="time=$event.detail.value"><view class="field">{{time}}　⌄</view></picker>
          </view>
          <ReminderDelivery :title="draft.name" :day="day" :time="time" @close="close" />
        </template>
        <template v-else-if="panel === 'packs'">
          <view class="tip">点选一份清单，自动补齐「我要带」里缺少的物品。</view>
          <scroll-view scroll-y class="pack-list">
            <view v-for="t in packs" :key="t.id" class="task">
              <view class="grow" @tap="startPack(t)"><view class="item-title">{{ t.name }}</view><view class="small">{{ t.items.join('、') }}</view></view>
              <text class="link" @tap="editPack(t)">编辑</text><button class="go" :disabled="busy" @tap="startPack(t)">使用</button>
            </view>
          </scroll-view>
          <button class="primary" @tap="editPack()">＋ 自定义出门清单</button>
        </template>
        <template v-else>
          <input v-model="draft.name" class="field" maxlength="16" placeholder="模板名称"/>
          <textarea v-model="draft.text" class="field area" maxlength="800" placeholder="用逗号或换行分隔，例如耳机、钥匙"/>
          <button class="primary" :disabled="busy" @tap="savePack">保存模板</button>
          <button v-if="draft.existing" class="remove" @tap="removePack">{{ draft.builtin ? '恢复默认' : '删除模板' }}</button>
        </template>
      </view>
    </view>
    <StickerCamera v-if="photoTarget" :item="photoTarget" @close="photoTarget=null"/>
  </view>
</template>
<script setup>
import StickerCamera from '../../components/StickerCamera.vue'
import { computed, ref, shallowRef } from 'vue'
const photoTarget = shallowRef(null)
import { onLoad, onShow, onHide, onUnload, onPullDownRefresh } from '@dcloudio/uni-app'
import WechatProfile from '../../components/WechatProfile.vue'
import ReminderDelivery from '../../components/ReminderDelivery.vue'
import BottomNav from '../../components/BottomNav.vue'
import { getSession } from '../../utils/auth'
import { cachedProducts, personalList, getOverview, getShoppingList, localShoppingList, observeStickers, getErrorMessage } from '../../utils/menuApi'
import { stickerIndex, defaultSticker } from '../../utils/stickers'

import {icons} from '../../utils/teamStyle'
import {arranged,readBoard,keyFor,renew,growth,schedule,repeatRules} from '../../utils/planner'
import {peekRead} from '../../utils/reads'
const types = [{key:'need', label:'我需要'}, {key:'bring', label:'我要带'}, {key:'buy', label:'我要买'}]
const labels = {need:'我需要', bring:'我要带', buy:'我要买'}
const verbs = {need:'备好了', bring:'带上了', buy:'买到了'}
const defaults = [
  {id:'commute',name:'日常通勤',items:['耳机','钥匙','手机','充电宝']},
  {id:'work',name:'上班',items:['工牌','电脑','充电器']},
  {id:'sport',name:'健身',items:['运动鞋','水杯','毛巾']},
  {id:'travel',name:'短途旅行',items:['身份证','换洗衣服','充电器','牙刷']},
  {id:'visit',name:'回老家',items:['身份证','钥匙','礼物']}
]
const account = ref('')
const now = ref(Date.now())
const personal = shallowRef(peekRead('personal')||null)
const legacy = shallowRef(null)
const teams = shallowRef(peekRead('overview')||[])
const avatar=ref('')
const profileOpen=ref(false)
function closeProfile(){
  profileOpen.value=false
  const user=getSession()
  if(!user) return
  account.value=user.account
  avatar.value=user.avatar
  uni.setStorageSync(keyFor('ProfilePrompt'),true)
}
const board=shallowRef({pins:[],order:[]})
const score=ref(0)
const weather=ref('')
const busy = ref(false)
const loading = ref(true)
const error = ref('')
const notice = ref(null)
const panel = ref('')
const draft = ref({})
const day = ref('')
const time = ref('')
let version = 0
let timer
const toast = title => uni.showToast({title,icon:'none'})
const go = url => uni.redirectTo({url})
const details = () => go('/pages/shopping/shopping?scope=private&all=1')
const openRecord = item => go('/pages/stats/stats?from=home'+(item.teamKey?'&key='+item.teamKey:''))
const pad = n => String(n).padStart(2,'0')
const date = d => [d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-')
const clock = d => pad(d.getHours()) + ':' + pad(d.getMinutes())
const stamp = ms => { if (!ms) return '时间未记录'; const d = new Date(ms); return (d.getMonth()+1) + '月' + d.getDate() + '日 ' + clock(d) }
const today = computed(() => date(new Date(now.value)))
const dateText = computed(() => { const d = new Date(now.value); return (d.getMonth()+1)+'月'+d.getDate()+'日　星期'+'日一二三四五六'[d.getDay()] })
const covers = shallowRef(new Map())
const personalIcon = computed(() => stickerIndex(personal.value?.gallery))
const localIcon = computed(() => stickerIndex(legacy.value?.gallery))
function picture(item) {
  if (item.teamKey) return defaultSticker(item.name)
  if (item.local) return localIcon.value(item)
  const icon = personalIcon.value(item)
  if (item.status !== 'done' && icon === defaultSticker(item.name)) return covers.value.get(item.name.trim()) || icon
  return icon
}
const own = computed(() => [
  ...(personal.value?.items || []).map(i => ({...i, personal:true, listKey:personal.value.listKey, uid:'p'+i.id})),
  ...(legacy.value?.items || []).map(i => ({...i, kind:i.kind||'buy', local:true, source:'本机', uid:'l'+i.id}))
])
const pending = computed(() => [
  ...own.value.filter(i => i.status === 'pending'),
  ...teams.value.flatMap(t => t.claims.map(i => ({...i, teamKey:t.listKey, source:t.teamName, uid:t.listKey+i.id})))
])
const visible = computed(() => arranged(pending.value, board.value, true).slice(0,5))
const upcoming=computed(()=>teams.value.filter(t=>!t.archived && t.eventDate>=today.value).sort((a,b)=>a.eventDate.localeCompare(b.eventDate)).slice(0,2))
function countdown(day){const days=Math.round((Date.parse(day)-Date.parse(today.value))/86400000);return days?'还有 '+days+' 天':'就在今天'}
const recent = computed(() => [
  ...own.value.filter(i => i.status === 'done'),
  ...teams.value.flatMap(t => t.recent.map((i,n) => ({...i,teamKey:t.listKey,source:t.teamName,uid:t.listKey+n})))
].sort((a,b) => b.updatedAt-a.updatedAt).slice(0,3))
const completions = computed(() => [
  ...own.value.filter(i => i.status === 'done').map(i => i.updatedAt),
  ...(personal.value?.archivedPurchases || []).map(i => i.updatedAt),
  ...teams.value.flatMap(t => t.helped)
])
const completeToday = computed(() => completions.value.filter(ms => date(new Date(ms)) === today.value).length)
const progress = computed(() => Math.round(100*completeToday.value / Math.max(1,completeToday.value+pending.value.length)))
const level = computed(() => Math.floor(Math.max(score.value,completions.value.length)/3)+1)
const greeting = computed(() => {
  const hour = new Date(now.value).getHours()
  if (!pending.value.length && completeToday.value) return '今天都搞定啦！'
  if(weather.value) return weather.value
  return (hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好')+'，'+account.value.slice(0,6)
})
const packs = computed(() => {
  const saved = personal.value?.templates || []
  return [...saved,...defaults.filter(t => !saved.some(p => p.id === t.id))]
})
const panelTitle = computed(() => ({new:'添加私人待办',edit:'编辑私人待办',remind:'预览微信提醒',packs:'出门检查',pack:'编辑出门清单'})[panel.value])
function weatherMenu(){
  const choices=['随时间变化','晴天，出门走走吧','雨天，别忘了带伞','天冷，记得添衣']
  uni.showActionSheet({itemList:choices,success:({tapIndex})=>{weather.value=tapIndex?choices[tapIndex]:'';uni.setStorageSync(keyFor('Scene'),{day:today.value,text:weather.value})}})
}
onLoad(q=>{if(q?.packs)openTemplates();if(q?.scene)weatherMenu()})
onShow(() => {
  if (!getSession()) return uni.reLaunch({url:'/pages/index/index'})
  account.value = getSession().account
  avatar.value = getSession().avatar
  if (!panel.value && getSession().hasProfile === false && !uni.getStorageSync(keyFor('ProfilePrompt'))) profileOpen.value=true
  covers.value = new Map(cachedProducts().filter(i=>i.imageUrl).map(i=>[i.name,i.imageUrl]))
  board.value=readBoard()
  score.value=uni.getStorageSync(keyFor('Growth'))||0
  const scene=uni.getStorageSync(keyFor('Scene'))
  weather.value=scene?.day===today.value?scene.text:''
  observeStickers(reload,true)
  load()
  clearInterval(timer)
  timer = setInterval(() => { if (!busy.value && !loading.value && !panel.value) load(true) },20000)
})
function stop() { clearInterval(timer); observeStickers(reload,false); version++ }
onHide(stop)
onUnload(stop)
onPullDownRefresh(async () => { try { await load(true) } finally { uni.stopPullDownRefresh() } })
function reload() { load(true) }
async function load(fresh=false) {
  if (busy.value || !getSession()) return
  const id = ++version
  now.value = Date.now()
  legacy.value = localShoppingList()
  const failed = []
  await Promise.all([
    personalList('get',{},fresh).then(data => {if (id===version) personal.value=data}).catch(()=>failed.push('私人清单')),
    getOverview(fresh).then(data => {if(id===version) teams.value=data}).catch(()=>failed.push('团队动态'))
  ])
  if (id===version) {
    loading.value=false
    growth(completions.value.length).then(n=>{if(id===version)score.value=n})
    if (!failed.includes('私人清单')) renew(personal.value,legacy.value).then(changed=>{if(changed && id===version)load()}).catch(()=>toast('重复待办同步失败'))
    error.value=failed.length ? failed.join('、') + '未同步' : ''
  }
}
function close() { if (!busy.value) panel.value='' }
function actions(item) {
  if (busy.value) return
  const list = item.teamKey ? ['预览微信提醒','打开来源团队','取消认领'] : ['预览微信提醒','编辑','删除']
  uni.showActionSheet({itemList:list,success:({tapIndex})=>{
    draft.value={...item}
    if (tapIndex===0) {
      const when = new Date(Date.now()+1800000)
      day.value=date(when); time.value=clock(when); panel.value='remind'
    } else if (tapIndex===1) {
      if (item.teamKey) go('/pages/shopping/shopping?key='+item.teamKey)
      else panel.value='edit'
    } else if (tapIndex===2) {
      uni.showModal({title:list[2]+'？',content:item.name,success:({confirm})=>{
        if(confirm) change(item.teamKey?'release':'remove',{itemId:item.id},item).then(ok=>{if(ok&&!item.teamKey && repeatRules().some(r=>r.uid===item.uid))schedule(item,0)})
      }})
    }
  }})
}
async function change(operation,payload,target={}) {
  if (busy.value) return false
  busy.value=true
  version++
  try {
    if (target.teamKey) {
      const result = await getShoppingList(operation,{...payload,listKey:target.teamKey,fromClaims:true})
      if (operation==='status' && payload.status==='done') {
        const done=result.items.find(i=>i.id===target.id && i.status==='done')
        notice.value=done ? {...done,teamKey:target.teamKey,listKey:target.teamKey,source:target.source} : null
      }
    } else if (target.local) legacy.value=localShoppingList(operation,payload)
    else personal.value=await personalList(operation,payload)
    return true
  } catch(e) { toast(getErrorMessage(e,'保存失败')); return false }
  finally {
    busy.value=false
    if (target.teamKey || loading.value || error.value) load()
    else growth(completions.value.length).then(n=>score.value=n)
  }
}
const newId = () => 'todo-'+Date.now()+'-'+Math.random().toString(36).slice(2)
function add() {
  if (busy.value) return
  draft.value={id:newId(),name:'',kind:'need',note:''}
  panel.value='new'
}
async function save() {
  const item=draft.value
  if (busy.value || !item.name.trim()) return
  const creating=panel.value==='new'
  const fields={name:item.name.trim(),kind:item.kind,note:item.note,brand:item.brand,store:item.store,recipient:item.recipient}
  if (await change(creating?'add':'edit',{itemId:item.id,item:fields},item)) {
    if(!creating){
      const rule=repeatRules().find(r=>r.uid===item.uid)
      if(rule)schedule({...item,...fields},rule.days)
    }
    close()
  }
}
async function finish(item) {
  if (await change('status',{itemId:item.id,status:'done'},item)) {
    now.value=Date.now()
    if (!item.teamKey) notice.value = own.value.find(i=>i.uid===item.uid) || null
    if (!notice.value) toast(item.teamKey ? '已同步到原团队' : '已完成')
  }
}
async function undo(){
  const item=notice.value
  if(item && await change('status',{itemId:item.id,status:'pending',undoAt:item.updatedAt},item)) notice.value=null
}
function takePhoto() { photoTarget.value = notice.value; notice.value=null }
function openTemplates(){panel.value='packs'}
function editPack(t){
  draft.value={id:t?.id || newId(),name:t?.name||'',text:t?.items.join('、')||'',existing:Boolean(t),builtin:defaults.some(d=>d.id===t?.id)}
  panel.value='pack'
}
async function savePack(){
  const t=draft.value
  const items=t.text.split(/[，,、\n]+/).map(s=>s.trim()).filter(Boolean)
  if (!t.name.trim() || !items.length) return toast('请填写名称和物品')
  if(await change('saveTemplate',{templateId:t.id,name:t.name,items})) openTemplates()
}
async function removePack(){
  if(await change('removeTemplate',{templateId:draft.value.id})) openTemplates()
}
async function startPack(t){
  if (!personal.value?.templates?.some(p=>p.id===t.id) && !await change('saveTemplate',{templateId:t.id,name:t.name,items:t.items})) return
  if(await change('startTemplate',{templateId:t.id})) { close(); go('/pages/shopping/shopping?kind=bring') }
}
</script>
<style scoped>
@import "../planner.css";
.outing{font-size:42rpx}.title{font-size:50rpx}.task{padding:16rpx 0}.plus{width:56rpx;line-height:56rpx}.saved{flex-wrap:wrap}
.avatar { flex:none; }
.sheet { max-height: 85vh; overflow-y: auto; }
</style>
