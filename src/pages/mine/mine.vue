<template>
  <view class="page">
    <view class="top-bar">
      <image v-if="session?.avatar" class="avatar" :src="session.avatar" mode="aspectFill" @tap="profileOpen=true"/>
      <view v-else class="avatar" @tap="profileOpen=true">{{ avatarText }}</view>
      <view class="profile">
        <text class="hello">我的</text>
        <text class="account">{{ session?.account || '未登录' }}</text>
        <text class="role">S{{Math.floor(points/3)+1}}　·　累计 {{points}} 点成长值</text>
      </view>
    </view>

    <view v-if="!expanded" class="section">
      <text class="section-title">我的生活</text>
      <view class="setting-card">
        <view v-for="entry in entries" :key="entry.title" class="setting-row" @tap="openEntry(entry)">
          <text class="setting-title">{{entry.title}}</text><text class="chevron">›</text>
        </view>
      </view>
    </view>
    <view class="section">
      <text class="section-title">常用设置</text>
      <view class="setting-card">
        <view v-if="!expanded" class="setting-row" @tap="go('/pages/home/home?packs=1')"><text class="setting-title">出门清单模板</text><text class="chevron">›</text></view>
        <view v-if="!expanded" class="setting-row" @tap="showRules=!showRules"><text class="setting-title">提醒与重复待办</text><text class="chevron">{{showRules?'−':'›'}}</text></view>
        <view v-if="showRules && !expanded" class="family-panel">
          <text class="hint">微信通知暂未开通，可在个人或团队清单中预览。重复待办会在打开清单时补齐。</text>
          <view class="setting-row" v-for="rule in routines" :key="rule.seed"><text class="setting-title">{{rule.item.name}} · {{rule.days===1?'每天':'每周'}}</text><button class="link" @tap="stopRule(rule)">停止重复</button></view>
          <button class="link" @tap="go('/pages/shopping/shopping')">去个人清单 ›</button>
        </view>
        <view v-if="!expanded" class="setting-row" @tap="profileOpen=!profileOpen"><text class="setting-title">个人资料</text><text class="chevron">›</text></view>
        <view v-if="!expanded" class="setting-row" @tap="go('/pages/home/home?scene=1')"><text class="setting-title">今日问候</text><text class="hint">按时间或天气选择 ›</text></view>
        <view class="setting-row" @tap="toggleFamily">
          <text class="setting-title">团队设置</text>
          <view class="row-end">
            <text>{{ family ? family.teamName + ' · ' + family.memberCount + ' 人' : '创建或加入' }}</text>
            <text class="chevron" :class="{ expanded: expanded }">›</text>
          </view>
        </view>
        <view v-if="expanded" class="family-panel">
          <text v-if="loading" class="hint">正在查看共享状态…</text>
          <button v-else-if="loadError" class="link" @tap="loadFamily">暂时无法读取，点此重试</button>
          <template v-else>
            <view v-if="family" class="team-list">
              <button v-for="team in family.teams" :key="team.listKey" class="team-chip" :class="{ current: family.listKey === team.listKey }" :disabled="busy" @tap="selectTeam(team)">
                {{ family.listKey === team.listKey ? '✓ ' : '' }}{{ team.name }}
              </button>
            </view>
            <view class="team-tabs">
              <button v-if="family" class="link" :class="{ active: mode === 'settings' }" @tap="chooseMode('settings')">团队设置</button>
              <button class="link" :class="{ active: mode === 'create' }" @tap="chooseMode('create')">新建团队</button>
              <button class="link" :class="{ active: mode === 'join' }" @tap="chooseMode('join')">邀请码加入</button>
            </view>
            <view v-if="mode==='settings' && family?.owner && !family.archived" class="invitation">
              <template v-if="canInvite">
                <button class="primary share" open-type="share" :disabled="busy">邀请微信好友</button>
                <text class="hint">好友点开卡片即可确认加入。卡片和邀请码自生成起 24 小时内有效，请只发给信任的人。</text>
                <view class="join-row">
                  <text class="invite-code" user-select>{{ family.inviteCode }}</text>
                  <button class="link" :disabled="busy" @tap="copyInvite">复制</button>
                  <button class="link" :disabled="busy" @tap="renewInvite">更新</button>
                </view>
              </template>
              <button v-else class="primary share" :disabled="busy" @tap="renewInvite">生成团队邀请</button>
            </view>
            <view v-if="mode==='create' || (mode==='settings' && family?.owner && !family.archived)" class="options">
              <text class="hint">团队图标和主题色</text>
              <view class="team-list">
                <button v-for="(icon,id) in icons" :key="id" class="team-chip" :class="{current:style.icon===id}" @tap="style.icon=id">{{icon}}</button>
              </view>
              <view class="team-list">
                <button v-for="(text,id) in tones" :key="id" class="team-chip" :class="[{current:style.color===id},id]" @tap="style.color=id">{{text}}</button>
              </view>
              <view class="team-list">
                <button class="team-chip" :class="{current:!style.temporary}" @tap="style.temporary=false">常驻</button>
                <button class="team-chip" :class="{current:style.temporary}" @tap="style.temporary=true">临时</button>
                <picker mode="date" :value="style.eventDate" @change="style.eventDate=$event.detail.value"><view class="team-chip">{{style.eventDate || '活动日期（可选）'}} ⌄</view></picker>
                <text v-if="style.eventDate" class="link" @tap="style.eventDate=''">清除</text>
              </view>
              <button v-if="mode==='settings'" class="link" :disabled="busy" @tap="updateFamily('style', style)">保存团队外观与日期</button>
            </view>
            <template v-if="mode === 'create'">
              <text class="hint">给团队取个名字，每个团队都有独立的清单和贴纸册。</text>
              <view class="join-row">
                <input v-model="teamInput" class="code-input" maxlength="16" confirm-type="done" placeholder="例如：周六去海边" @confirm="createTeam" />
                <button class="primary" :disabled="busy || !teamInput.trim()" @tap="createTeam">创建</button>
              </view>
            </template>
            <template v-else-if="mode === 'join'">
              <text class="hint">加入后会切换到新团队，原来的清单仍然保留。</text>
              <view class="join-row">
                <input v-model="inviteInput" class="code-input" maxlength="24" confirm-type="done" placeholder="输入 16 位邀请码" @confirm="joinFamily" />
                <button class="primary" :disabled="busy || !inviteInput.trim()" @tap="joinFamily">加入</button>
              </view>
            </template>
            <template v-else-if="family">
              <button v-if="family.owner" class="link" :disabled="busy" @tap="archiveTeam">{{family.archived ? '恢复团队' : '归档团队'}}</button>
              <view v-if="!family.archived">
              <template v-if="family.owner">
                <text class="hint">团队名称</text>
                <view class="join-row">
                  <input v-model="renameInput" class="code-input" maxlength="16" confirm-type="done" placeholder="团队名称" @confirm="renameTeam" />
                  <button class="primary" :disabled="busy || !renameInput.trim() || renameInput.trim() === family.teamName" @tap="renameTeam">改名</button>
                </view>
              </template>
              <text class="hint">我在这个团队的称呼</text>
              <view class="join-row">
                <input v-model="familyName" class="code-input" maxlength="12" confirm-type="done" placeholder="例如：小玉" @confirm="saveFamilyName" />
                <button class="primary" :disabled="busy || !familyName.trim() || familyName.trim() === family.myName" @tap="saveFamilyName">保存</button>
              </view>
              </view>
              <view class="family-actions">
                <button class="link" :disabled="busy" @tap="openShopping">{{family.archived ? '查看回忆' : '查看团队清单'}} ›</button>
                <button class="link danger" :disabled="busy" @tap="leaveFamily">退出团队</button>
              </view>
            </template>
          </template>
          <text v-if="message" class="feedback">{{ message }}</text>
        </view>
      </view>
      <button class="logout-btn" :disabled="busy" @tap="handleLogout">退出登录</button>
    </view>

    <BottomNav active="mine" />
    <StickerAlbum v-if="panel === 'album'" @close="panel = ''"/>
    <PreferenceSheet v-if="panel === 'preferences'" @close="panel = ''"/>
    <WechatProfile v-if="profileOpen" @close="closeProfile"/>
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow, onUnload, onShareAppMessage } from '@dcloudio/uni-app'
import StickerAlbum from '../../components/StickerAlbum.vue'
import PreferenceSheet from '../../components/PreferenceSheet.vue'
import WechatProfile from '../../components/WechatProfile.vue'
import BottomNav from '../../components/BottomNav.vue'
import { icons, tones } from '../../utils/teamStyle'
import { getSession, logout } from '../../utils/auth'
import { getShoppingList } from '../../utils/menuApi'

const session = ref(null)
import {keyFor,repeatRules} from '../../utils/planner'
const points=ref(0), showRules=ref(false), profileOpen=ref(false), routines=ref([])
function closeProfile(){
  profileOpen.value = false
  session.value = {...getSession()}
  uni.setStorageSync(keyFor('ProfilePrompt'),true)
}
function stopRule(rule){
  uni.showModal({title:'停止重复？',content:rule.item.name+' 将不再自动添加。已有待办将保留。',success:({confirm})=>{
    if(!confirm)return
    routines.value=repeatRules().filter(r=>r.seed!==rule.seed)
    uni.setStorageSync(keyFor('Routines'),routines.value)
  }})
}
const panel = ref('')
function openEntry(entry) {
  if (entry.panel) panel.value = entry.panel
  else go(entry.url)
}
const entries = [
  {title:'生活记录',url:'/pages/stats/stats'},
  {title:'我的贴纸册',panel:'album'},
  {title:'我的物品库',url:'/pages/library/library'},
  {title:'专属偏好',panel:'preferences'}
]
const go = url => uni.redirectTo({url})
const blankStyle = () => ({icon:'home',color:'olive',temporary:false,eventDate:''})
const style = ref(blankStyle())
let initialMode = ''
let targetKey = ''
const family = ref(null)
const expanded = ref(false)
const loading = ref(false)
const loadError = ref(false)
const busy = ref(false)
const inviteInput = ref('')
const familyName = ref('')
const message = ref('')
const mode = ref('settings')
const teamInput = ref('')
const renameInput = ref('')

onLoad(options => {
  expanded.value = options?.teams === '1'
  targetKey = options?.key || ''
  initialMode = options?.mode || ''
})

function chooseMode(next) {
  if (busy.value) return
  message.value = ''
  if (next === 'create') style.value=blankStyle()
  if (next === 'settings') displayTeam(family.value)
  mode.value = next
}

function selectTeam(team) {
  if (team.listKey === family.value?.listKey) return chooseMode('settings')
  return updateFamily('switch', { listKey: team.listKey })
}

function createTeam() {
  if (teamInput.value.trim()) return updateFamily('create', { teamName: teamInput.value.trim(), ...style.value })
}

function renameTeam() {
  const teamName = renameInput.value.trim()
  if (teamName && family.value?.owner && teamName !== family.value.teamName) return updateFamily('renameTeam', { teamName })
}

let expiryTimer
const canInvite = ref(false)
onUnload(() => clearTimeout(expiryTimer))

function displayTeam(data) {
  clearTimeout(expiryTimer)
  const remaining = data?.inviteUntil - Date.now()
  canInvite.value = !!data?.inviteCode && remaining > 0
  if (canInvite.value) expiryTimer = setTimeout(() => { canInvite.value = false }, remaining)
  family.value = data
  targetKey = data?.listKey || ''
  style.value = data ? {icon:data.icon,color:data.color,temporary:data.temporary,eventDate:data.eventDate} : blankStyle()
  familyName.value = data?.myName || ''
  renameInput.value = data?.teamName || ''
  mode.value = data ? 'settings' : 'create'
}

onShow(() => {
  session.value = getSession()
  if (!session.value) {
    uni.reLaunch({ url: '/pages/index/index' })
    return
  }
  points.value=uni.getStorageSync(keyFor('Growth'))||0
  routines.value=repeatRules()
  if (expanded.value) loadFamily()
})

const avatarText = computed(() => (session.value?.account || 'C').slice(0, 1).toUpperCase())

function toggleFamily() {
  if (busy.value) return
  expanded.value = !expanded.value
  if (expanded.value) loadFamily()
}

async function loadFamily() {
  if (loading.value || busy.value) return
  loading.value = true
  loadError.value = false
  message.value = ''
  try {
    displayTeam(await getShoppingList('get', {listKey:targetKey}, true))
    if (['create','join'].includes(initialMode)) chooseMode(initialMode)
    initialMode = ''
  } catch {
    loadError.value = true
  } finally {
    loading.value = false
  }
}

async function updateFamily(operation, payload = {}) {
  if (busy.value || loading.value) return
  busy.value = true
  message.value = ''
  try {
    const data = await getShoppingList(operation, { listKey: family.value?.listKey, ...payload })
    displayTeam(data)
    if (operation === 'create') teamInput.value = ''
    inviteInput.value = ''
    const titles = { style:'外观已保存', archive:'已更新团队状态', create: '团队已创建', join: '已加入团队', switch: '已切换团队', renameTeam: '团队已改名', invite: '邀请码已更新', leave: '已退出团队', setName: '称呼已保存' }
    uni.showToast({ title: titles[operation], icon: 'success' })
  } catch (error) {
    message.value = String(error.code || '').startsWith('shopping-') ? error.message : '操作失败，请稍后重试'
    if (error.code === 'shopping-team-missing' || error.code === 'shopping-no-room') loadError.value = true
  } finally {
    busy.value = false
  }
}

function joinFamily() {
  const code = inviteInput.value.replace(/[\s-]/g, '').toUpperCase()
  if (!/^[0-9A-F]{16}$/.test(code)) {
    message.value = '请检查邀请码，应为 16 位数字和字母 A–F'
    return
  }
  return updateFamily('join', { code })
}

onShareAppMessage(({ from }) => {
  // Never share a screenshot of settings or attach an invite to a menu share.
  const imageUrl = '/static/stickers/basket.png'
  const team = family.value
  if (from === 'button' && expanded.value && mode.value === 'settings' &&
      !busy.value && !loading.value && team?.owner && !team.archived && canInvite.value && team.inviteUntil > Date.now()) {
    return { title: '邀请你加入「' + team.teamName + '」', imageUrl,
      path: '/pages/index/index?invite=' + team.inviteCode }
  }
  return { title: "Corn's Menu · 一起准备吧", path: '/pages/index/index', imageUrl }
})

function copyInvite() {
  if (family.value.inviteUntil <= Date.now()) {
    message.value = '邀请码已过期，请重新生成'
    return
  }
  uni.setClipboardData({ data: family.value.inviteCode })
}

function renewInvite() {
  if (!canInvite.value) return updateFamily('invite')
  uni.showModal({
    title: '更新邀请码？',
    content: '更新后，之前发出的微信卡片和邀请码都会立即失效。',
    confirmText: '更新',
    success: ({ confirm }) => { if (confirm) updateFamily('invite') }
  })
}

function leaveFamily() {
  uni.showModal({
    title: '退出「' + family.value.teamName + '」？',
    content: family.value.memberCount === 1 ? '你是最后一位成员，退出会删除这个团队的清单、偏好、贴纸和记录。其他团队不受影响。' : '你认领的商品会重新开放认领，清单和专属偏好会留给其他成员。',
    confirmText: '退出',
    confirmColor: '#B44835',
    success: ({ confirm }) => { if (confirm) updateFamily('leave') }
  })
}

function openShopping() {
  go((family.value.archived ? '/pages/stats/stats' : '/pages/shopping/shopping') + '?key=' + family.value.listKey)
}

function saveFamilyName() {
  const name = familyName.value.trim()
  if (name && name !== family.value?.myName) return updateFamily('setName', { name })
}

function archiveTeam() {
  const archived = !family.value.archived
  uni.showModal({title:archived?'归档团队？':'恢复团队？',content:archived?'所有成员仍能查看回忆，团队清单将暂停编辑。':'恢复后大家可以继续添加和认领。',success:({confirm})=>{if(confirm)updateFamily('archive',{archived})}})
}

function handleLogout() {
  uni.showModal({
    title: '退出登录',
    content: '退出后将关闭自动登录。下次可用微信一键登录，清单和记录都会保留。',
    confirmText: '退出',
    confirmColor: '#8E8E93',
    success: (res) => {
      if (!res.confirm) return
      logout()
      uni.reLaunch({ url: '/pages/index/index' })
    }
  })
}
</script>

<style>
page {
  background: #F7F6F1;
}
.options .team-list{flex-wrap:wrap;margin-top:16rpx;align-items:center}.team-chip.rose{color:#af5943}.team-chip.blue{color:#347899}.team-chip.gold{color:#a46116}.team-chip.olive{color:#768620}
</style>

<style scoped>
.section+.section{margin-top:32rpx}
.page {
  min-height: 100vh;
  padding: 124rpx 32rpx calc(170rpx + env(safe-area-inset-bottom));
  box-sizing: border-box;
  background:
    radial-gradient(circle at 84% 0%, rgba(255, 214, 10, 0.14), transparent 34%),
    linear-gradient(180deg, #FAF9F4 0%, #F7F6F1 56%, #F2F2ED 100%);

}

.top-bar {
  display: flex;
  align-items: center;
  gap: 22rpx;
  margin-bottom: 42rpx;
}

.avatar {
  width: 112rpx;
  height: 112rpx;
  border-radius: 34rpx;
  background: #FFB340;
  color: #1D1D1F;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 46rpx;
  font-weight: 900;
  box-shadow: 0 14rpx 32rpx rgba(255, 159, 10, 0.22);
}

.profile {
  min-width: 0;
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 8rpx;
}

.hello {
  font-size: 24rpx;
  font-weight: 900;
  color: #A85F00;
}

.account {
  font-size: 42rpx;
  font-weight: 900;
  color: #1D1D1F;
  line-height: 1.25;
}

.role {
  font-size: 24rpx;
  color: #6E6E73;
}

.section {
  margin-bottom: 28rpx;
}

.section-title {
  display: block;
  margin: 0 0 14rpx 6rpx;
  font-size: 24rpx;
  font-weight: 900;
  color: #8E8E93;
}

.setting-card {
  padding: 6rpx 30rpx;
  border-radius: 30rpx;
  background: rgba(255, 255, 255, 0.88);
  border: 1px solid rgba(60, 60, 67, 0.10);
  box-shadow: 0 12rpx 30rpx rgba(60, 60, 67, 0.09);
}

.setting-row + .setting-row {border-top:1rpx solid #efeee8}
.setting-row {
  min-height:88rpx;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 18rpx;
}

.setting-title {
  display: block;
  font-size: 29rpx;
  font-weight: 650;
  color: #1D1D1F;
  line-height: 1.45;
}

.hint, .feedback {
  display: block;
  margin-top: 8rpx;
  font-size: 24rpx;
  color: #6E6E73;
  line-height: 1.7;
}

.chevron {
  color: #a6a69e;
  font-size: 42rpx;
}

.row-end { min-width: 0; max-width: 65%; }
.row-end text:first-child { white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.team-list, .team-tabs { display: flex; flex-wrap: wrap; gap: 12rpx; }
.team-chip { max-width: 100%; margin: 0; border-radius: 22rpx; padding: 0 22rpx; font-size: 26rpx; line-height: 70rpx; background: #F4F4F7; color: #535356; overflow-wrap: anywhere; }
.team-chip.current { color: #5F6D06; background: #EFF4D5; font-weight: 800; }
.team-tabs { margin: 16rpx 0; border-bottom: 1px solid #F1EEE6; }
.team-tabs .link { flex: 1; color: #77777C; }
.team-tabs .active { color: #995800; border-bottom: 4rpx solid #F1B740; border-radius: 0; }
.join-row + .hint { margin-top: 26rpx; }
.family-panel {
  margin-top: 24rpx;
  padding-top: 22rpx;
  border-top: 1px solid rgba(60, 60, 67, 0.10);
}

.row-end, .join-row, .family-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16rpx;
  font-size: 25rpx;
  color: #6E6E73;
}

.expanded { transform: rotate(90deg); }
.join-row { margin-top: 18rpx; }
.code-input, .invite-code {
  min-width: 0;
  flex: 1;
  font-size: 27rpx;
  color: #1d1d1f;
  line-height: 80rpx;
  height: 80rpx;
  background: #F5F5F8;
  border-radius: 20rpx;
  padding: 0 18rpx;
}
.invite-code {
  font-family: monospace;
  font-weight: 700;
  text-align: center;
  background: #FFF4D9;
}
button::after { border: 0; }
.primary, .link {
  margin: 0;
  padding: 0;
  font-size: 26rpx;
  font-weight: 800;
  line-height: 80rpx;
  background: transparent;
  color: #995800;
}
.primary { background: #829511; color: white; width: 116rpx; border-radius: 22rpx; }
.invitation { margin: 28rpx 0; }
.invitation .share { width: 100%; margin-bottom: 14rpx; }
.invitation .link { padding: 0 6rpx; }
.invitation .invite-code { font-size: 24rpx; padding: 0 6rpx; }
.primary[disabled] { background: #E8E9DC; color: #696F51; }
.feedback, .danger { color: #AB402C; }

.logout-btn {
  margin: 30rpx auto 0;
  height: 74rpx;
  max-width: 320rpx;
  border-radius: 22rpx;
  background: rgba(242, 242, 247, 0.74);
  color: #6E6E73;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 25rpx;
  font-weight: 900;
}

</style>
