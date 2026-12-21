import {test} from 'node:test'
import assert from 'node:assert/strict'
import {application} from '../core.mjs'
import {run} from '../workflow.mjs'
import {mkdtempSync,realpathSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setImmediate as tick} from 'node:timers/promises'

const team=['openai','muse'].map(id=>({id,mode:'relay',model:'application'}))
const providers=async()=>team.map(({id})=>({id,name:id,modes:[{id:'relay',ready:true},{id:'api',ready:true}]}))
const brief='Une page'
async function init(t){
  const home=realpathSync(mkdtempSync(join(tmpdir(),'oscar-relay-')))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const app=application({providers,ask:async()=>assert.fail('Remote call'),home,run})
  const {id}=await app('create',{folder:home,name:'exemple',brief})
  await app('run',{team,id,brief});await tick()
  return {app,id}
}
test('Transfert entre deux applications sans aucun appel API',async t=>{
  const {app,id}=await init(t)
  const answers=[{tasks:[{title:'Page',goal:'Rédiger la page'}]},
  {offers:[{task:'t1',author:10,reviewer:6}],note:'HTML'},
  {offers:[{task:'t1',author:6,reviewer:10}],note:'Validation'},
  {summary:'page',files:[{path:'index.html',content:'Bonjour'}]},
  {approved:true,feedback:'OK'}]
  for(const a of answers){
    const {request}=await app('get',{id})
    assert.ok(request.prompt)
    await assert.rejects(app('reply',{id,request:request.id,answer:'malformé'}))
    await app('reply',{id,request:request.id,answer:JSON.stringify(a)})
    await assert.rejects(app('reply',{id,request:request.id,answer:'{}'}))
    await tick()
  }
  assert.equal((await app('get',{id})).sessions[0].status,'approved')
})
test('Arrêt immédiat pendant un transfert manuel',async t=>{
  const {app,id}=await init(t)
  await app('cancel',{id});await tick()
  assert.equal((await app('get',{id})).sessions[0].status,'stopped')
})
test('Pilote limité aux éléments visibles, texte simple et directions reconnues',async ()=>{
  let result
  const app=application({providers,ask:async()=>JSON.stringify(result)})
  const plan=()=>app('pilotPlan',{agent:{id:'openai',mode:'api',model:'m'},goal:'Chercher',snapshot:'[1] Recherche'})
  result={index:1,kind:'type',text:'Bruxelles',reason:'Recherche'}
  assert.deepEqual(await plan(),result)
  result.index=2;await assert.rejects(plan())
  result.index=1;result.kind='shell';await assert.rejects(plan())
  result.kind='scroll';await assert.rejects(plan())
  result.kind='type';result.text='a\nb';await assert.rejects(plan())
})
