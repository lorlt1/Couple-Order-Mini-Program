// Page scripts run unchanged. Network and database latency are simulated separately.
const fs = require('node:fs'), path = require('node:path'), vm = require('node:vm')
const assert = require('node:assert/strict')
const root = path.resolve(__dirname, '..')
const read = f => fs.readFileSync(path.join(root, f), 'utf8')
const strip = s => s.replace(/^import [\s\S]*? from ['"][^'"]+['"]\s*$/gm,'').replace(/^export /gm,'')
const sleep = n => new Promise(resolve=>setTimeout(resolve,n))
const session = {userId:'wx-'+'a'.repeat(32)}
let calls=0, writes=0, inserts=0
const saved=[]
const collection={async add({data}) {
  inserts++
  await sleep(5)
  const rows=[].concat(data)
  saved.push(...rows)
  return {ids:rows.map(row=>row.id)}
}}
const cloud={init(){},database:()=>({collection:()=>collection}),getWXContext:()=>({OPENID:'test'})}
const load=require('node:module').createRequire(path.join(root,'cloudfunctions/menuApi/index.js'))
const api=vm.createContext({console,process,Buffer,exports:{},require:n=>n==='wx-server-sdk'?cloud:load(n)})
vm.runInContext(read('cloudfunctions/menuApi/index.js'),api)
const ctx=vm.createContext({
  ...require('vue'),console,onLoad(){},onShow(){},onHide(){},onUnload(){},onPullDownRefresh(){},
  getSession:()=>session, isCloudReady:()=>true, setTimeout, clearTimeout,
  uni:{getStorageSync(){},setStorageSync(){writes++},showToast(){},showLoading(){},hideLoading(){},showModal(o){o.success({confirm:true})}},
  wx:{cloud:{async callFunction({data}){
    calls++
    await sleep(80)
    if(data.action==='shoppingList')return {result:{ok:true,data:{listKey:data.listKey,items:[]}}}
    return {result:await api.exports.main(data)}
  }}}
})
for(const file of ['reads','menuApi','planner','stickers'])vm.runInContext(strip(read('src/utils/'+file+'.js')),ctx)
function page(name,fields){
  const code=read('src/pages/'+name+'/'+name+'.vue').split('<script setup>')[1].split('</script>')[0]
  return vm.runInContext('(function(){'+strip(code)+'\nreturn {'+fields+'}})()',ctx)
}
function bench(f){
  const samples=[]
  for(let n=0;n<13;n++){
    const t=performance.now()
    for(let j=0;j<10;j++)f()
    if(n>=4)samples.push(performance.now()-t)
  }
  return +samples.sort((a,b)=>a-b)[4].toFixed(3)
}
async function main(){
  const shop=page('shopping','room,board,rules,pending')
  const items=Array.from({length:100},(_,i)=>({id:String(i),name:'购物清单'+i,status:'pending'}))
  shop.rules.value=items.slice(0,25).map(i=>({uid:'p'+i.id,days:7}))
  shop.board.value={pins:['p10','p11'],order:items.map(i=>'p'+i.id)}
  const pending10Ms=bench(()=>{
    shop.room.value={items}
    assert.equal(shop.pending.value.length,100)
    assert.equal(shop.pending.value[0].id,'10')
  })
  const match1000Ms=bench(()=>{for(const item of items)ctx.defaultSticker(item.name)})
  const lib=page('library','confirmAndSaveRecognizedProducts,menuItems')
  const start=performance.now()
  await lib.confirmAndSaveRecognizedProducts(items.slice(0,20))
  const importMs=Math.round(performance.now()-start)
  assert.equal(lib.menuItems.value.length,20)
  assert.equal(saved.length,20)
  assert.ok(saved.every(row=>row.createdBy==='test'))
  console.log({pending10Ms,match1000Ms,importMs,calls,inserts,writes})
  const team=()=>ctx.getShoppingList('get',{listKey:'trip',withStickers:true})
  await team()
  const t=performance.now(), before=calls
  await team()
  console.log({repeatTeamMs:+(performance.now()-t).toFixed(3),extraCalls:calls-before})
}
main().catch(e=>{console.error(e);process.exitCode=1})
