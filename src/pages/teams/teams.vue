<template>
  <view class="page">
    <text class="brand">Corn's Menu</text>
    <view class="row between"><text class="title">我的团队</text><button class="link" @tap="archive=!archive">{{archive?'返回团队':'已归档 · '+count}}</button></view>
    <view class="sub">{{ archive ? '保留一起准备过的每件小事' : '和熟悉的人，一起准备。' }}</view>
    <view v-if="error" class="warning" @tap="load(true)">团队没有加载成功，点此重试</view>
    <view v-for="team in shown" :key="team.listKey" class="card" :class="team.color">
      <view class="row">
        <view class="emblem" @tap="open(team)">{{icons[team.icon]}}</view>
        <view class="grow" @tap="open(team)">
          <view class="heading">{{team.teamName}}</view>
          <view class="small">{{team.memberCount}} 人 · {{team.temporary?'临时':'常驻'}}{{team.eventDate?' · '+countdown(team.eventDate):''}}</view>
        </view>
        <button v-if="!archive" class="link" @tap="memories(team)">回忆</button>
        <button class="link" @tap="settings(team)">设置 ›</button>
      </view>
      <view @tap="open(team)">
        <view class="row between summary">
          <text>{{team.pending}} 件待办 · 已完成 {{team.completed}} 件</text>
          <text v-if="team.claims.length">我负责 {{team.claims.length}} 件</text>
        </view>
        <view class="track"><view :style="{width: percent(team)+'%'}"/></view>
        <view class="row">
          <view class="grow"><image v-for="(name,i) in team.preview" :key="i" :src="defaultSticker(name)" class="mini" mode="aspectFit"/></view>
          <text class="link">{{ archive ? '查看回忆' : '打开清单' }}　→</text>
        </view>
      </view>
    </view>
    <view v-if="!shown.length && !error" class="card empty">
      <image class="basket" mode="aspectFit" src="/static/stickers/basket.png"/>
      <view class="heading">{{loading?'正在加载…':archive?'还没有归档的团队':'和谁一起准备？'}}</view>
      <view class="tip" v-if="!archive">给团队起个名字，邀请家人或朋友加入。</view>
    </view>
    <view class="row" v-if="!archive">
      <button class="primary grow" @tap="manage('create')">＋ 新建团队</button>
      <button class="join grow" @tap="manage('join')">邀请码加入</button>
    </view>
    <BottomNav active="teams"/>
  </view>
</template>
<script setup>
import { ref, computed, shallowRef } from 'vue'
import { onShow, onPullDownRefresh } from '@dcloudio/uni-app'
import BottomNav from '../../components/BottomNav.vue'
import { getOverview } from '../../utils/menuApi'
import { getSession } from '../../utils/auth'
import { defaultSticker } from '../../utils/stickers'
import { icons } from '../../utils/teamStyle'
import {peekRead} from '../../utils/reads'
const teams=shallowRef(peekRead('overview')||[])
const loading=ref(true)
const error=ref(false)
const archive=ref(false)
const shown=computed(()=>teams.value.filter(t=>t.archived===archive.value))
const count=computed(()=>teams.value.filter(t=>t.archived).length)
const percent=t=>Math.round(100*t.completed/Math.max(t.completed+t.pending,1))
function countdown(day) {
  const today=new Date()
  const days=Math.round((new Date(day.replace(/-/g,'/')).getTime()-today.setHours(0,0,0,0))/86400000)
  return days>0?'还有 '+days+' 天':days===0?'就在今天':day
}
const manage=mode=>uni.redirectTo({url:'/pages/mine/mine?teams=1&mode='+mode})
const memories=t=>uni.redirectTo({url:'/pages/stats/stats?key='+t.listKey})
const settings=t=>uni.redirectTo({url:'/pages/mine/mine?teams=1&key='+t.listKey})
const open=t=>uni.redirectTo({url:(t.archived?'/pages/stats/stats':'/pages/shopping/shopping')+'?key='+t.listKey})
let version=0
async function load(fresh=false){
  const id=++version
  try {
    const data=await getOverview(fresh)
    if(id===version){teams.value=data;error.value=false}
  }catch{error.value=true}finally{loading.value=false}
}
onShow(()=>getSession()?load():uni.reLaunch({url:'/pages/index/index'}))
onPullDownRefresh(async()=>{await load(true);uni.stopPullDownRefresh()})
</script>
<style scoped>
@import "../planner.css";
.card{--tint:#eff2d7;--ink:#778618}
.gold{--tint:#fff0cc;--ink:#b4751a}
.rose{--tint:#ffebe3;--ink:#b66048}
.blue{--tint:#e2effa;--ink:#377299}
.emblem{width:88rpx;line-height:88rpx;text-align:center;background:var(--tint);font-size:46rpx;border-radius:26rpx}
.summary{margin:26rpx 0 17rpx;color:#65655d;font-size:24rpx}
.track{margin-bottom:22rpx}
.track view{background:var(--ink)}
.mini{margin-right:8rpx}
.card .link{color:var(--ink)}
.join{color:#875309;background:#ffefcb;padding:19rpx}
.basket{width:190rpx;height:190rpx;margin:30rpx auto}
.heading{overflow-wrap:anywhere}
</style>
