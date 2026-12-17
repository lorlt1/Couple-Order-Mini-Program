import { getSession } from './auth'
import { personalList, localShoppingList, listOrders } from './menuApi'

export const keyFor = name => 'corn'+name+':'+getSession().userId
export const taskKey = i => i.uid || (i.local?'l':'p')+(i.rawId||i.id)
export function readBoard(){
  return uni.getStorageSync(keyFor('Board')) || {pins:[],order:[]}
}
export function arranged(items, board, prioritizeTeams = false) {
  const pinned = new Set(board.pins)
  const rank = new Map(board.order.map((key,i)=>[key,i]))
  const priority = (item,key) => pinned.has(key) ? 0 : prioritizeTeams && item.teamKey ? 1 : 2
  return items.slice().sort((a,b)=>{
    const x=taskKey(a), y=taskKey(b)
    return priority(a,x)-priority(b,y) || (rank.get(x)??board.order.length)-(rank.get(y)??board.order.length)
  })
}
export function localItems(snapshot) {
  return (snapshot?.items || []).map(i=>({...i,kind:i.kind||'buy',rawId:i.id,id:'local:'+i.id,local:true}))
}
// A recurring item is recreated on the first visit of the next due day.
// Keep personal routines on this device, never in a team's snapshot.
export function repeatRules(){return uni.getStorageSync(keyFor('Routines'))||[]}
export function schedule(item,days){
  const key=taskKey(item)
  const rules=repeatRules().filter(r=>r.uid!==key)
  if(days){
    const {name,kind,brand='',note='',store='',recipient=''}=item
    rules.push({uid:key,days,seed:Date.now().toString(36)+Math.random().toString(36).slice(2,7),
      local:!!item.local,item:{name,kind,brand,note,store,recipient},next:nextDay(Date.now(),days)})
  }
  uni.setStorageSync(keyFor('Routines'),rules)
  return rules
}
function nextDay(ms,days){
  const d=new Date(ms)
  return new Date(d.getFullYear(),d.getMonth(),d.getDate()+days).getTime()
}
let running
export function renew(privateData,legacy){
  const session=getSession()
  if (running?.session===session) return running.promise
  const promise=async()=>{
    let changed=false
    const now=Date.now()
    for(const rule of repeatRules()){
      if(rule.next>now || getSession()!==session) continue
      const list=rule.local?legacy:privateData
      if(!list) continue
      let date=rule.next
      while(nextDay(date,rule.days)<=now) date=nextDay(date,rule.days)
      const prev=list.items.find(i=>(rule.local?'l':'p')+i.id===rule.uid)
      let uid=rule.uid
      if(!prev || (prev.status==='done' && prev.updatedAt<date)){
        const id='repeat-'+rule.seed+'-'+date
        const payload={itemId:id,item:rule.item}
        if(rule.local) localShoppingList('add',payload)
        else await personalList('add',payload)
        uid=(rule.local?'l':'p')+id
        changed=true
      }
      if(getSession()!==session) return false
      const rules=repeatRules()
      const target=rules.find(r=>r.seed===rule.seed)
      if(target){
        Object.assign(target,{uid,next:nextDay(date,rule.days)})
        uni.setStorageSync(keyFor('Routines'),rules)
      }
    }
    return changed
  }
  const job={session,promise:promise().finally(()=>{if(running===job)running=null})}
  running=job
  return job.promise
}

let historical
export async function growth(count){
  const session=getSession()
  if(historical?.session!==session) historical={session,orders:listOrders().catch(()=>[])}
  const orders=await historical.orders
  if(getSession()!==session) return 0
  const old=orders.filter(o=>o.status!=='cancelled').reduce((sum,o)=>sum+(Number(o.totalCount)||1),0)
  const key=keyFor('Growth')
  const previous=uni.getStorageSync(key)||0
  const total=Math.max(previous,count+old)
  if(total>previous) uni.setStorageSync(key,total)
  return total
}
