<template>
  <view class="bottom-nav">
    <view
      v-for="item in visibleTabs"
      :key="item.key"
      class="nav-item"
      :class="{ active: (parent || active) === item.key }"
      @click="go(item)"
    >
      <image class="symbol" :src="item.icon" mode="aspectFit"/>
      <text class="nav-text">{{ item.label }}</text>
    </view>
  </view>
</template>

<script setup>
const props = defineProps({
  parent: String,
  active: {
    type: String,
    default: 'home'
  }
})

const visibleTabs = [
  { key: 'home', label: '首页', url: '/pages/home/home' },
  { key: 'personal', label: '个人', url: '/pages/shopping/shopping?scope=private' },
  { key: 'teams', label: '团队', url: '/pages/teams/teams' },
  { key: 'mine', label: '我的', url: '/pages/mine/mine' }
].map(tab => ({...tab, icon:'/static/dock/'+tab.key+'.svg'}))

let lastTap = 0
function go(item) {
  const now = Date.now()
  if (item.key === props.active || now - lastTap < 350) return
  lastTap = now
  uni.redirectTo({
    url: item.url,
    fail: () => {
      uni.reLaunch({
        url: item.url,
        fail: () => {
          lastTap = 0
          uni.showToast({ title: '页面打开失败，请重试', icon: 'none' })
        }
      })
    }
  })
}
</script>

<style scoped>
.bottom-nav {
  position: fixed;
  left: 24rpx;
  right: 24rpx;
  bottom: calc(18rpx + env(safe-area-inset-bottom));
  z-index: 900;
  height: 118rpx;
  padding: 10rpx;
  border-radius: 36rpx;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.78), rgba(255, 255, 255, 0.36)),
    #fffdf8;
  border: 1px solid rgba(255, 255, 255, 0.72);
  box-shadow:
    0 22rpx 48rpx rgba(60, 60, 67, 0.18),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.88),
    inset 0 -12rpx 26rpx rgba(168, 95, 0, 0.06);
  display: flex;
  box-sizing: border-box;
  overflow: hidden;
}

.bottom-nav::before {
  content: '';
  position: absolute;
  left: 26rpx;
  right: 26rpx;
  top: 10rpx;
  height: 2rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.92);
}

.bottom-nav::after {
  content: '';
  position: absolute;
  left: 50%;
  bottom: -44rpx;
  width: 360rpx;
  height: 96rpx;
  border-radius: 999rpx;
  transform: translateX(-50%);
  background: rgba(255, 179, 64, 0.12);
  filter: blur(20rpx);
}

.nav-item {
  position: relative;
  z-index: 1;
  flex: 1;
  min-width: 0;
  height: 98rpx;
  flex-direction: column;
  gap: 5rpx;
  border-radius: 28rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #8E8E93;
  font-weight: 900;
  overflow: hidden;
}

.nav-item.active {
  color: #7A4A00;
  background:
    linear-gradient(135deg, rgba(255, 255, 255, 0.74), rgba(255, 179, 64, 0.24)),
    rgba(255, 255, 255, 0.44);
  box-shadow:
    0 10rpx 24rpx rgba(255, 159, 10, 0.16),
    inset 0 2rpx 0 rgba(255, 255, 255, 0.92),
    inset 0 -8rpx 18rpx rgba(168, 95, 0, 0.08);
}

.nav-item.active::before {
  content: '';
  position: absolute;
  left: 18rpx;
  right: 18rpx;
  top: 10rpx;
  height: 2rpx;
  border-radius: 999rpx;
  background: rgba(255, 255, 255, 0.82);
}

.symbol { width: 39rpx; height: 39rpx; opacity: .64; filter: grayscale(1); }
.active .symbol { opacity: 1; filter: none; }
.nav-text {
  font-size: 22rpx;
  line-height: 1;
  letter-spacing: 0;
}
</style>
