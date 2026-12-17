const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const read = p => fs.readFileSync(require('node:path').join(__dirname,'../src',p),'utf8')
const strip = s => s.replace(/^import .*$/gm,'').replace(/^export /gm,'')
let session = {account:'微信用户',avatar:''}
let prompt, shown, options, uploads = [], saved = [], auth, closed = 0
const wx = {
  getPrivacySetting: o => o.success({needAuthorization:true}),
  requirePrivacyAuthorize: o => auth ? o.fail(auth) : o.success(),
  chooseMedia: o => { options = o; o.success({tempFiles:[{tempFilePath:'tmp://test.jpg'}]}) },
  openAppAuthorizeSetting: () => { shown = true }
}
const ctx = vm.createContext({
  wx, setTimeout, clearTimeout, ref: require('vue').ref,
  uni:{showModal: o => { prompt = o },showToast(){}},
  getSession: () => session, defineEmits: () => () => closed++,
  defineProps: () => ({item:{id:'item1',updatedAt:42,personal:true}}),
  onUnmounted(){}, captureSticker:(...args)=>uploads.push(args),
  saveWechatProfile: async (...args)=>saved.push(args)
})
vm.runInContext(strip(read('utils/photos.js')),ctx)
function component(name,fields) {
  const code = strip(read('components/'+name+'.vue').split('<script setup>')[1].split('</script>')[0])
  return vm.runInContext('(function(){'+code+'\nreturn {'+fields+'}})()',ctx)
}
async function main(){
  const camera = component('StickerCamera','pick,close')
  auth = {errno:112,errMsg:'api scope is not declared in the privacy agreement'}
  await camera.pick('camera')
  assert.match(prompt.content,/声明/)
  assert.equal(options,undefined)
  assert.equal(uploads.length,0)
  auth = null
  prompt = null
  const media = wx.chooseMedia
  wx.chooseMedia = o => o.fail({errMsg:'chooseMedia:fail cancel'})
  await camera.pick('camera')
  assert.equal(prompt,null)
  assert.equal(uploads.length,0)
  wx.chooseMedia = o => o.fail({errMsg:'chooseMedia:fail system permission denied'})
  await camera.pick('camera')
  assert.equal(shown,undefined)
  prompt.success({confirm:true})
  assert.equal(shown,true)
  wx.chooseMedia = media
  await camera.pick('camera')
  assert.equal(options.sourceType.join(), 'camera')
  assert.equal(options.mediaType.join(), 'image')
  assert.equal(uploads[0][0].updatedAt,42)
  assert.equal(uploads[0][1],'tmp://test.jpg')
  assert.equal(closed,1)
  await camera.pick('camera')
  assert.equal(uploads.length,1)

  const profile = component('WechatProfile','authorize,needsPrivacy,choose,preview,pickAlbum,save,remove,avatarFailed')
  assert.equal(profile.needsPrivacy.value,true)
  await profile.authorize()
  assert.equal(profile.needsPrivacy.value,false)
  profile.avatarFailed({detail:{errno:112}})
  assert.match(prompt.content,/头像/)
  profile.choose({detail:{avatarUrl:'tmp://avatar'}})
  assert.equal(profile.preview.value,'tmp://avatar')
  await profile.pickAlbum()
  assert.equal(options.sourceType.join(),'album')
  assert.equal(profile.preview.value,'tmp://test.jpg')
  assert.equal(saved.length,0)
  let crop
  wx.createOffscreenCanvas = () => ({
    createImage:()=>({width:800,height:600,set src(v){this.onload()}}),
    getContext:()=>({drawImage:(img,...args)=>{crop=args}}),
    toDataURL:()=> 'data:image/jpeg;base64,/9j/xyz'
  })
  const form = {detail:{value:{nickname:''}}}
  await Promise.all([profile.save(form),profile.save(form)])
  assert.deepEqual(crop,[100,0,600,600,0,0,160,160])
  assert.deepEqual(saved,[['微信用户','/9j/xyz']])
  profile.remove()
  await profile.save(form)
  assert.equal(saved.at(-1)[1],'')
  delete wx.chooseMedia
  ctx.uni.chooseImage = o => o.success({tempFilePaths:['legacy.jpg']})
  assert.equal((await ctx.choosePhotos('album'))[0],'legacy.jpg')
  session = {account:'other'}
  await profile.save(form)
  assert.equal(saved.length,2)
  console.log('PASS photo permission, cancellation, retry, album, camera, avatar crop, save and account isolation')
}
main().catch(e=>{console.error(e);process.exitCode=1})
