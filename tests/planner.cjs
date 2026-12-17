const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const file=p=>fs.readFileSync(require('path').resolve(__dirname,'../src/',p),'utf8')
const strip=s=>s.replace(/^import .*$/gm,'').replace(/^export /gm,'')
const storage=new Map()
let session={userId:'a',account:'小玉'}, modal, target
const legacy={items:[{name:'耳机',id:'same',kind:'bring',status:'pending'}],local:true}
const cloud={personal:true,items:[{name:'钥匙',id:'same',kind:'bring',status:'pending'}]}
const added=[]
const ctx=vm.createContext({
  ...require('vue'),console, Date, setTimeout, clearTimeout, setInterval:()=>0,clearInterval(){},
  getSession:()=>session, onLoad:f=>ctx.load=f,onShow:f=>ctx.show=f,onHide(){},onUnload(){},onPullDownRefresh(){},
  observeStickers(){},listProducts:async()=>[],listOrders:async()=>[{totalCount:5}],
  getOverview:async()=>[],peekRead:key=>key==='personal'?cloud:[],cachedProducts:()=>[],
  uni:{getStorageSync:key=>storage.get(key),setStorageSync:(k,v)=>storage.set(k,v),showToast(){},showModal:o=>modal=o},
  wx:{createSelectorQuery:()=>({selectAll(){return this},boundingClientRect(cb){cb([{bottom:56},{bottom:120}]);return this},exec(){}})},
  localShoppingList(op,p){if(op==='add')added.push(p);return legacy},
  personalList:async(op,p)=>{if(op==='add')added.push(p);return cloud},
  getShoppingList:async(op,p)=>{target=p},
})
for(const f of ['planner','stickers','teamStyle'])vm.runInContext(strip(file('utils/'+f+'.js')),ctx)
function page(n,fields){
  const script=strip(file('pages/'+n+'/'+n+'.vue').split('<script setup>')[1].split('</script>')[0])
  return vm.runInContext('(function(){'+script+'\n return {'+fields+'}})()',ctx)
}
async function main(){
  const stats = page('stats','purchaseItems')
  const item = {id:'a', name:'耳机', status:'done', updatedAt:1234}
  for (const list of [{local:true,items:[item]}, {personal:true,items:[item],listKey:'p'}, {items:[],archivedPurchases:[item],listKey:'team'}]) {
    const [photo] = stats.purchaseItems(list)
    assert.equal(photo.updatedAt, item.updatedAt)
    assert.equal(photo.listKey, list.listKey || '')
    assert.equal(photo.personal, !!list.personal)
    assert.equal(photo.local, !!list.local)
  }
  const shop=page('shopping','reminderContent,openReminder,closeReminder,pending,pin,photoItem,sharing,confirmShare,board,pickKind,startDrag,dragMove,endDrag')
  ctx.load({kind:'bring'})
  ctx.show()
  assert.equal(shop.pending.value.length,2)
  shop.openReminder()
  assert.match(shop.reminderContent.value,/耳机/)
  assert.match(shop.reminderContent.value,/钥匙/)
  shop.closeReminder()
  const [privateItem,local]=shop.pending.value
  assert.equal(shop.photoItem(local).local,true)
  assert.equal(shop.photoItem(local).personal,false)
  assert.equal(shop.photoItem(privateItem).personal,true)
  shop.startDrag(privateItem)
  shop.dragMove({touches:[{clientY:90}]})
  shop.endDrag()
  assert.equal(shop.pending.value[0].name,'耳机')
  shop.startDrag(local)
  shop.dragMove({touches:[{clientY:90}]})
  shop.endDrag()
  assert.equal(shop.pending.value[0].name,'钥匙')
  shop.pin(local)
  assert.equal(shop.pending.value[0].name,'耳机')
  shop.sharing.value={item:{...privateItem,note:'私密',photo:'不分享'}}
  shop.confirmShare({listKey:'trip',teamName:'旅行'})
  assert(!target)
  await modal.success({confirm:true})
  assert.equal(target.listKey,'trip')
  assert.deepEqual(Object.keys(target.item).sort(),['kind','name'])
  const rules=ctx.schedule(local,1)
  rules[0].next=Date.now()-10000
  await ctx.renew(cloud,legacy)
  assert.equal(added.length,0)
  legacy.items[0].status='done'
  legacy.items[0].updatedAt=Date.now()-86400000
  rules[0].next=Date.now()-10000
  await Promise.all([ctx.renew(cloud,legacy),ctx.renew(cloud,legacy)])
  assert.equal(added.length,1)
  for(let i=0;i<7;i++)cloud.items.push({name:'备忘'+i,id:'t'+i,status:'pending',kind:'need'})
  const home=page('home','visible,level')
  ctx.load({});ctx.show()
  await new Promise(resolve=>setImmediate(resolve))
  assert.equal(home.visible.value.length,5)
  assert.equal(home.level.value,3)
  session={userId:'b'}
  assert.equal(ctx.repeatRules().length,0)
  assert.equal(ctx.readBoard().pins.length,0)
  console.log('PASS planner page logic, privacy, dragging, pinning, preview, routines, growth and 5-item cap')
}
main().catch(e=>{console.error(e);process.exitCode=1})
