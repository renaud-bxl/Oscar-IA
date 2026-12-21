import test from 'node:test'
import assert from 'node:assert/strict'
import {secondBrain} from '../second-brain.mjs'
import {oscarConnector} from '../second-brain-personal.mjs'
import {experiments} from '../simulation.mjs'
const key=ch=>'os_'+ch.repeat(48)
const sample={id:'sb-example'}
const project={id:'sample1',root:'virtual',demo:false,team:[],notes:[],sessions:[],name:'Atelier',brief:'Plan en contre-plongée'}
function demo(t){
  const sent=[]
  const block=t.mock.method(globalThis,'fetch',()=>assert.fail('Appel externe interdit'))
  const f={sent}
  const fetchImpl=async(url,o)=>{
    assert.equal(url,'https://second-brain.yconlab.net/api/public-routes/oscar')
    const user=new Headers(o.headers).get('X-Oscar-Key')===key('b')?'B':'A'
    const d=JSON.parse(o.body)
    sent.push({user,...d})
    if(f.reply)return f.reply(d)
    const result=d.action==='connect'?{can_read:true,can_write:true}
      :d.action==='search'?{results:[{title:'Palette',content:'Fictif '+user,extra:'Ne pas afficher'}]}
      :{id:'one',title:d.title,stored_at:'2026-01-01T10:00:00Z',duplicate:false}
    return Response.json({ok:true,assistant:'Oscar',...result})
  }
  const brain=secondBrain({connector:oscarConnector({fetchImpl}),simulateBatch:true})
  const lab=experiments({sharedBrain:brain})
  t.after(()=>{lab.close();assert.equal(block.mock.callCount(),0)})
  f.do=(a,d={},p=project)=>lab.handles(a,{id:p.id,...d})?lab.handle(a,{id:p.id,...d}):
    brain.handle(a,{id:p.id,...d},p,()=>p)
  f.connect=(c='a',mode='read')=>f.do('sbConnect',{mode,confirmed:true,credential:key(c)},sample)
  return f
}
test('Route Oscar · accueil partagé avec le projet, recherche bornée, changement de clé et aucune donnée croisée',async t=>{
  const f=demo(t)
  assert.equal((await f.do('sbStatus',{},sample)).personal,true)
  assert.equal((await f.connect()).homeOnly,true)
  await assert.rejects(f.do('sbPrepareSearch',{query:'Palette'},sample))
  for(const test of [key('b'),'token=exemple','', 'é'.repeat(121)])await assert.rejects(f.do('sbPrepareSearch',{query:test}))
  const show=async()=>{
    const draft=await f.do('sbPrepareSearch',{query:'Palette'})
    return f.do('sbSearch',{ref:draft.ref,confirmed:true})
  }
  assert.deepEqual(await show(),[{id:'1',title:'Palette',body:'Fictif A'}])
  const old=await f.do('sbPrepareSearch',{query:'Palette'})
  await f.connect('b')
  await assert.rejects(f.do('sbSearch',{ref:old.ref,confirmed:true}))
  assert.deepEqual(await show(),[{id:'1',title:'Palette',body:'Fictif B'}])
  assert.deepEqual(f.sent.filter(d=>d.action==='search'),['A','B'].map(user=>({user,action:'search',query:'Palette',limit:10})))
  await assert.rejects(f.do('sbPrepareRead',{ids:['1']}))
  await f.do('sbDisconnect',{},sample)
  assert.equal((await f.do('sbStatus')).mode,'off')
})
test('Route Oscar · aucun repli sur Muse, en-têtes et réponses non conformes rejetés',async t=>{
  const f=demo(t)
  for(const response of [
    ()=>new Response('page de connexion',{headers:{'Content-Type':'text/html'}}),
    ()=>Response.redirect('https://elsewhere.invalid/'),
    ()=>Response.json({ok:true,assistant:'muse',can_read:true,can_write:true}),
    ()=>Response.json({ok:true,assistant:'oscar',can_write:true}),
    ()=>Response.json({ok:true,assistant:'oscar',can_read:true,can_write:true,padding:'z'.repeat(262145)})
  ]){
    f.reply=response
    await assert.rejects(f.connect())
    assert.equal((await f.do('sbStatus')).mode,'off')
  }
  assert.equal(f.sent.length,5)
})
test('Route Oscar · aucune écriture du studio de démonstration ni du lot d’un autre projet',async t=>{
  const f=demo(t)
  await f.connect('a','write')
  await assert.rejects(f.do('sbPrepareBatch',{selection:['project']},sample))
  const {ref}=await f.do('sbPrepareBatch',{selection:['project']})
  const approval={ref,confirmed:true,privateConfirmed:false,indices:[0]}
  await assert.rejects(f.do('sbCommitBatch',approval,{...project,id:'other'}))
  assert.equal(f.sent.length,1)
  await f.do('sbConnect',{mode:'demo'},sample)
  assert.equal((await f.do('sbStatus')).mode,'off')
  await assert.rejects(f.do('sbCommitBatch',approval))
  assert.equal(f.sent.length,1)
})
