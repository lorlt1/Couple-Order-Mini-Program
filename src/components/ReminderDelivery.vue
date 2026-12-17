<template>
  <view class="notification">
    <view class="top">
      <text class="source">微信服务通知</text>
      <text class="badge">仅预览</text>
    </view>
    <view class="title">日程提醒</view>
    <view class="line">
      <text class="key">提醒事项</text>
      <text class="value">{{ title || '暂无待办' }}</text>
    </view>
    <view class="line">
      <text class="key">提醒时间</text>
      <text class="value">{{ day }} {{ time }}</text>
    </view>
  </view>
  <view class="note">通知暂未开通，本次预览不会保存或发送。</view>
  <button class="close" @tap="$emit('close')">完成预览</button>
</template>

<script setup>
defineProps({ title: String, day: String, time: String })
defineEmits(['close'])
</script>

<style scoped>
.notification { margin-top:26rpx; padding:28rpx; border:1rpx solid #e8e7e1; background:#fff; border-radius:26rpx; box-shadow:0 10rpx 26rpx rgba(46,45,30,.05); }
.top,.line { display:flex; align-items:center; }
.top { justify-content:space-between; font-size:24rpx; }
.source { color:#42764a; font-weight:600; }
.badge { background:#fff3d9; color:#885600; font-size:22rpx; padding:6rpx 14rpx; border-radius:12rpx; }
.title { color:#21231d; margin:20rpx 0; font-size:32rpx; font-weight:750; }
.line { align-items:flex-start; margin-top:12rpx; font-size:27rpx; line-height:1.55; }
.key { flex:none; width:142rpx; color:#73766e; }
.value { flex:1; min-width:0; overflow-wrap:anywhere; color:#272921; }
.note { margin:20rpx 0; color:#76766f; line-height:1.5; font-size:24rpx; }
.close { border-radius:22rpx; background:#829511; color:#fff; font-weight:700; font-size:28rpx; line-height:80rpx; }
.close::after { border:none; }
</style>
