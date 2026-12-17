const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const vue = require('vue')
const read = file => fs.readFileSync(path.resolve(__dirname,'..',file),'utf8')
const session={userId:'tester'}
const removed=[],events=[],operations=[]
let confirm=false
const picture={name:'手机',id:'one',updatedAt:1,imageUrl:'https://example.invalid/photo.jpg',canDelete:true,photoKey:'1'}
const list={listKey:'test',personal:true,preferences:[],gallery:[picture]}
const ctx=vm.createContext({
  ...vue, onLoad(){},onShow(){},onUnload(){},onShareAppMessage(){},
  defineProps:()=>({}),defineEmits:()=>name=>events.push(name),
  getSession:()=>session,
  uni:{showToast(){},showModal:o=>o.success({confirm}),redirectTo(){throw Error('unexpected redirect')}},
  deletePurchasePhoto:async item=>removed.push(item),
  localShoppingList:()=>({preferences:[],gallery:[],local:true}),
  personalList:async (op,p)=>{
    operations.push(op)
    if(op==='savePreference') list.preferences=[{...p.item,id:p.preferenceId}]
    if(op==='removePreference') list.preferences=[]
    return list
  }
})
const tick=()=>new Promise(resolve=>setImmediate(resolve))
function component(file,names){
  const code=read('src/'+file+'.vue').split('<script setup>')[1].split('</script>')[0].replace(/^import [\s\S]*? from ['"][^'"]+['"]\s*$/gm,'')
  return vm.runInContext('(function(){'+code+'\nreturn {'+names+'}})()',ctx)
}
async function main(){
  const mine=component('pages/mine/mine','entries,openEntry,panel')
  for(const [title,key] of [['我的贴纸册','album'],['专属偏好','preferences']]){
    mine.openEntry(mine.entries.find(e=>e.title===title))
    assert.equal(mine.panel.value,key)
  }
  const album=component('components/StickerAlbum','managing,photos,remove,canManage')
  await tick()
  const photo=album.photos.value[0]
  assert.equal(photo.name,'手机')
  assert.ok(album.canManage.value)
  confirm=true
  album.remove(photo)
  assert.equal(removed.length,0)
  album.managing.value=true
  confirm=false
  album.remove(photo)
  assert.equal(removed.length,0)
  confirm=true
  album.remove(photo)
  await tick()
  assert.equal(removed.length,1)
  assert.equal(album.photos.value.length,0)
  assert.equal(album.managing.value,false)
  const pref=component('components/PreferenceSheet','edit,draft,preferences,save,remove,add')
  await tick()
  pref.edit()
  Object.assign(pref.draft.value,{name:' 冰美式 ',recipient:'小玉',note:'少冰'})
  await pref.save()
  const first=pref.preferences.value[0]
  assert.equal(first.name,'冰美式')
  pref.edit(first)
  pref.draft.value.note='去冰'
  await pref.save()
  assert.equal(pref.preferences.value[0].note,'去冰')
  assert.equal(pref.preferences.value[0].id,first.id)
  await pref.add(first)
  assert.equal(operations.at(-1),'add')
  pref.edit(first)
  pref.remove()
  await tick()
  assert.equal(pref.preferences.value.length,0)
  console.log('PASS inline panels, preview/manage guards, cancel/delete, create/edit/add/remove preference')
}
main().catch(e=>{console.error(e);process.exitCode=1})
