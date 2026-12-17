const fs = require('node:fs'), vm = require('node:vm'), assert = require('node:assert/strict')
const { shoppingList } = require('../cloudfunctions/menuApi/shoppingList')
const src = file => fs.readFileSync(require('node:path').join(__dirname, '../src', file), 'utf8')
const strip = text => text.replace(/^import .*$/gm,'').replace(/^export /gm,'')
const docs = new Map(), storage = new Map()
const db = {
  collection: () => ({ doc: id => ({
    get: async () => ({ data: structuredClone(docs.get(id) || null) }),
    set: async ({ data }) => docs.set(id, structuredClone({ ...data, _id:id })),
    remove: async () => docs.delete(id)
  }) }),
  runTransaction: fn => fn(db)
}
let session, url, logins=0, joins=0, timer
const ctx = vm.createContext({
  ...require('vue'), console, getSession: () => session, shouldResumeLogin: () => true,
  getEntryPage: () => '/home', loginWithWechat: async () => {logins++; session={userId:'friend'}},
  getShoppingList: (operation, body) => {
    assert(session)
    joins++
    return shoppingList(db, {}, session.userId, {operation,...body})
  },
  onUnload(){}, onShow: f => ctx.show=f, onLoad:f => ctx.load=f, onShareAppMessage:f => ctx.share=f,
  setTimeout: (fn,wait) => timer={fn,wait}, clearTimeout: () => timer=null,
  uni: {
    reLaunch: o => {url=o.url; o.success?.()}, showModal:o => modal=o, showToast(){},
    setStorageSync:(k,v) => storage.set(k, structuredClone(v)), getStorageSync:k => structuredClone(storage.get(k))
  },
  wx: {}
})
for (const name of ['planner']) vm.runInContext(strip(src('utils/'+name+'.js')),ctx)
function page(name, fields) {
  const script=strip(src('pages/'+name+'/'+name+'.vue').split('<script setup>')[1].split('</script>')[0])
  return vm.runInContext('(function(){'+script+'\n return {'+fields+'}})()',ctx)
}
async function main() {
  const owner = await shoppingList(db, {}, 'owner', {operation:'create',teamName:'周六的野餐'})
  const mine = page('mine','displayTeam,expanded')
  mine.expanded.value=true
  mine.displayTeam(owner)
  const card = ctx.share({from:'button'})
  assert.equal(card.path,'/pages/index/index?invite='+owner.inviteCode)
  assert(card.imageUrl && card.title.includes(owner.teamName))
  assert(!ctx.share({from:'menu'}).path.includes('invite'))
  mine.displayTeam({...owner, inviteUntil:Date.now()-1})
  assert(!ctx.share({from:'button'}).path.includes('invite'))
  mine.displayTeam({...owner, owner:false})
  assert(!ctx.share({from:'button'}).path.includes('invite'))
  function open(invite=owner.inviteCode) {
    url=null
    const login=page('index','enter,skipInvite,error,invalid')
    ctx.load({invite})
    ctx.show()
    return login
  }
  const first=open()
  assert.equal(logins+joins,0)
  await Promise.all([first.enter(),first.enter()])
  assert.equal(logins,1)
  assert.equal(joins,1)
  assert.equal(url,'/pages/shopping/shopping?key='+owner.listKey)
  await open().enter()
  assert.equal(url,'/pages/teams/teams')
  assert.equal(logins,1)
  assert(open('bad').invalid.value)
  open().skipInvite()
  assert.equal(joins,2)
  await shoppingList(db, {}, 'owner', {operation:'invite',listKey:owner.listKey})
  const expired=open()
  await expired.enter()
  assert(expired.invalid.value && expired.error.value.includes('失效'))
  assert.equal(url,null)

  const preview=src('components/ReminderDelivery.vue')
  assert.match(preview,/仅预览/)
  assert.match(preview,/不会保存或发送/)
  assert.match(preview,/提醒时间/)
  for(const file of ['components/ReminderDelivery.vue','utils/planner.js','App.vue','pages/shopping/shopping.vue','pages/home/home.vue','pages/mine/mine.vue']){
    assert.doesNotMatch(src(file),/requestSubscribeMessage|addPhone(Repeat)?Calendar|resumeReminders|pauseReminders|cancelInApp/)
  }
  console.log('PASS invite card, login, join, rotation and preview-only notification UI')
}
main().catch(e=>{console.error(e);process.exitCode=1})
