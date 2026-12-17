<template>
  <view class="page">
    <view class="brand">Corn's Menu</view>
    <view class="welcome">
      <view class="still-life" aria-hidden="true">
        <view class="glow" />
        <image class="sticker mat" src="/static/stickers/mat.png" mode="aspectFit" />
        <image class="sticker basket" src="/static/stickers/basket.png" mode="aspectFit" />
        <image class="sticker flask" src="/static/stickers/flask.png" mode="aspectFit" />
        <image class="sticker berries" src="/static/stickers/strawberry.png" mode="aspectFit" />
      </view>
      <text class="title">{{ invited ? '团队邀请' : '一起准备吧' }}</text>
      <view v-if="invited" class="subtitle">
        <view>加入后，你们就能一起准备团队清单。</view>
        <view>你的个人清单仍然只有自己可见。</view>
      </view>
      <view v-else class="subtitle">
        <view>自己的小事，和大家的计划。</view>
        <view>想买的、要带的，都记得。</view>
      </view>
    </view>
    <view class="actions">
      <text v-if="error" class="error">{{ error }}</text>
      <button class="login" :loading="loading" :disabled="loading" @tap="enter">
        {{ loading ? '请稍候…' : actionLabel }}
      </button>
      <button v-if="invited && !invalid" class="skip" :disabled="loading" @tap="skipInvite">{{ joined ? '返回首页' : '暂不加入' }}</button>
      <text v-else class="hint">使用当前微信身份，无需注册或填写密码</text>
    </view>
  </view>
</template>

<script setup>
import { ref, computed } from 'vue'
import { onShow, onLoad } from '@dcloudio/uni-app'
import { getShoppingList } from '../../utils/menuApi'
import { getSession, getEntryPage, loginWithWechat, shouldResumeLogin } from '../../utils/auth'

const loading = ref(false)
const error = ref('')

const invited = ref(false)
const signedIn = ref(!!getSession())
const joined = ref('')
const invalid = ref(false)
let code = ''
const actionLabel = computed(() => {
  if (!invited.value) return error.value ? '重新登录' : '微信一键登录'
  if (joined.value) return '查看团队'
  if (invalid.value) return '返回首页'
  return signedIn.value ? '确认加入团队' : '微信登录并加入团队'
})

onLoad(query => {
  if (query?.invite === undefined) return
  invited.value = true
  code = String(query.invite).toUpperCase()
  if (!/^[0-9A-F]{16}$/.test(code)) {
    invalid.value = true
    error.value = '邀请不完整，请让创建者重新发送'
  }
})

onShow(() => {
  if (!invited.value && shouldResumeLogin() && !error.value) enter()
})

function skipInvite() {
  if (loading.value) return
  invited.value = false
  code = ''
  error.value = ''
  if (getSession() || shouldResumeLogin()) enter()
}

async function enter() {
  if (loading.value) return
  if (invited.value && invalid.value) return skipInvite()
  loading.value = true
  error.value = ''
  try {
    if (!getSession()) await loginWithWechat()
    signedIn.value = true
    if (invited.value && !joined.value) {
      try {
        const team = await getShoppingList('join', { code })
        joined.value = '/pages/shopping/shopping?key=' + encodeURIComponent(team.listKey)
      } catch (err) {
        if (err.code === 'shopping-already-joined') {
          joined.value = '/pages/teams/teams'
        } else {
          invalid.value = ['shopping-invite-expired', 'shopping-invite-invalid'].includes(err.code)
          throw new Error(invalid.value ? '邀请已失效，请让创建者重新发送' :
            err.code === 'shopping-room-full' ? '团队已满 12 人' : '暂时无法加入，请稍后重试')
        }
      }
    }
    uni.reLaunch({
      url: invited.value ? joined.value : getEntryPage(),
      fail: () => {
        error.value = '页面打开失败，请重试'
        loading.value = false
      }
    })
  } catch (failure) {
    error.value = failure?.errMsg ? '微信连接失败，请检查网络后重试' : failure?.message || '登录失败，请稍后重试'
    loading.value = false
  }
}
</script>

<style scoped>
.page {
  box-sizing: border-box;
  min-height: 100vh;
  padding: 128rpx 48rpx calc(70rpx + env(safe-area-inset-bottom));
  display: flex;
  flex-direction: column;
  background: radial-gradient(circle at 85% 0%, #FFF3C7, transparent 38%),
    linear-gradient(180deg, #FAF9F4, #F4F3ED);
}
.brand { color: #A85F00; font-size: 27rpx; font-weight: 800; }
.welcome { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 60rpx 0 86rpx; }
.still-life { position: relative; width: 500rpx; height: 340rpx; margin-bottom: 44rpx; }
.glow { position: absolute; inset: 10rpx 90rpx; border-radius: 50%; background: #FCECC0; }
.sticker { position: absolute; filter: drop-shadow(0 12rpx 12rpx rgba(104,72,17,.15)); }
.mat { width: 192rpx; height: 170rpx; left: 6rpx; bottom: 24rpx; transform: rotate(-12deg); }
.basket { width: 272rpx; height: 272rpx; left: 107rpx; bottom: 38rpx; transform: rotate(-4deg); }
.flask { width: 148rpx; height: 220rpx; right: 19rpx; bottom: 23rpx; transform: rotate(10deg); }
.berries { width: 99rpx; height: 99rpx; right: 136rpx; bottom: 0; transform: rotate(10deg); }
.title { color: #20201E; font-size: 64rpx; line-height: 1.35; font-weight: 900; }
.subtitle, .hint, .error { display: block; text-align: center; color: #71716D; }
.subtitle { font-size: 28rpx; line-height: 1.8; margin-top: 22rpx; }
.login { background: #829511; color: #FFF; border-radius: 32rpx; line-height: 100rpx; font-size: 32rpx; font-weight: 800; box-shadow: 0 14rpx 30rpx rgba(129,147,17,.19); }
.login::after { border: 0; }
.login[disabled] { background: #A1AF53; color: #FFF; }
.skip { background: transparent; margin-top: 12rpx; font-size: 28rpx; color: #805100; }
.skip::after { border: 0; }
.hint { margin-top: 28rpx; font-size: 24rpx; }
.error { margin-bottom: 22rpx; font-size: 26rpx; color: #A04E27; }
</style>
