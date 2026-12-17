const assert = require('node:assert/strict')
const { shoppingList } = require('../cloudfunctions/menuApi/shoppingList')
const { createHash } = require('node:crypto')
const docs = new Map()
const db = {
  collection: () => ({ doc: id => ({
    get: async () => ({ data: structuredClone(docs.get(id) || null) }),
    set: async ({ data }) => docs.set(id, structuredClone({ ...data, _id: id })),
    remove: async () => docs.delete(id)
  }) }),
  runTransaction: fn => fn(db)
}
const deleted = []
const cloud = {
  deleteFile: async ({ fileList }) => deleted.push(...fileList),
  getTempFileURL: async ({fileList}) => ({ fileList: fileList.map(fileID => ({fileID, tempFileURL: 'mock-' + fileID})) })
}
const call = (user, operation = 'get', listKey, payload = {}) => shoppingList(db, cloud, user, { operation, listKey, ...payload })
const member = user => 'm_' + createHash('sha256').update(user).digest('hex').slice(0, 32)
const personal = (user,operation='get',payload={}) =>
  shoppingList(db, cloud, user, {operation,...payload}, true)
async function main() {
  const itemId = 'private-earphones'
  const p = await personal('a','add',{itemId,item:{name:'耳机',kind:'bring'}})
  assert.equal(p.personal,true)
  assert.equal(p.inviteCode,'')
  assert.equal(docs.has(member('a')),false)
  assert.equal((await personal('b','get',{userId:'a'})).items.length,0)
  await assert.rejects(personal('b','get',{listKey:p.listKey}))
  await assert.rejects(personal('a','invite'),{code:'permission-denied'})
  await assert.rejects(call('a','get',p.listKey,{personal:true}))
  const templateId = 'commute'
  await personal('a','saveTemplate',{templateId,name:'出门',items:['耳机','钥匙','钥匙']})
  await personal('a','startTemplate',{templateId})
  assert.equal((await personal('a','startTemplate',{templateId})).items.length,2)
  assert.equal((await personal('b')).templates.length,0)
  const t = await call('a','create',undefined,{teamName:'露营小队',icon:'tent',temporary:true})
  const key=t.listKey
  const b=await call('b','join',undefined,{code:t.inviteCode})
  assert(!JSON.stringify(b).includes('耳机'))
  assert(!b.templates)
  await call('a','create',undefined,{teamName:'同学会'})
  const task={itemId:'shared-in-team'}
  await call('a','add',key,{ ...task,item:{name:'帐篷',kind:'bring'} })
  await call('a','claim',key,task)
  const overview=await call('a','overview')
  assert.equal(overview.length,2)
  assert.equal(overview.flatMap(team=>team.claims).length,1)
  assert.equal(overview.find(team=>team.listKey===key).icon,'tent')
  assert.equal((await call('b','overview'))[0].claims.length,0)
  const complete={...task,status:'done',fromClaims:true}
  await call('a','release',key,task)
  await assert.rejects(call('a','status',key,complete),{code:'shopping-claimed'})
  await call('a','claim',key,task)
  await call('a','status',key,complete)
  assert.equal((await call('b','get',key)).items[0].status,'done')
  assert.equal((await personal('a')).items.length,2)
  const done=(await call('b','get',key)).items[0]
  const thanks={...task,updatedAt:done.updatedAt, enabled:true}
  await assert.rejects(call('a','thank',key,thanks))
  await call('b','thank',key,thanks)
  assert.equal((await call('b','thank',key,thanks)).items[0].thankCount,1)
  assert.equal((await call('a','get',key)).items[0].thanked,false)
  await assert.rejects(call('b','status',key,{...task,status:'pending',undoAt:done.updatedAt}))
  assert.equal((await call('b','thank',key,{...thanks,enabled:false})).items[0].thankCount,0)
  const gift={itemId:'surprise-for-b',forMember:true,item:{name:'蛋糕',recipient:'陌生人',note:'生日快乐'}}
  await assert.rejects(call('a','surprise',key,gift),{code:'shopping-member-missing'})
  gift.item.recipient=b.myName
  await call('a','surprise',key,gift)
  assert.equal((await call('b','get',key)).items[0].note,'生日快乐')
  await assert.rejects(call('b','archive',key,{archived:true}),{code:'permission-denied'})
  await call('a','archive',key,{archived:true})
  await assert.rejects(call('a','remove',key,task),{code:'team-archived'})
  await assert.rejects(call('c','join',undefined,{code:t.inviteCode}))
  assert.equal((await call('b','overview'))[0].completed,2)
  await call('a','archive',key,{archived:false})
  assert.equal((await call('b','get',key)).items.length,2)
  assert.equal((await personal('a','removeTemplate',{templateId})).templates.length,0)
  console.log('PASS private isolation, templates, team claims, completion, gifts, archive and restore')
}
main().catch(error=>{console.error(error);process.exitCode=1})
