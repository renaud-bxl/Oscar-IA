import {test} from 'node:test'
import assert from 'node:assert/strict'
import {application} from '../core.mjs'
import {run} from '../workflow.mjs'
import {mkdtempSync,realpathSync,rmSync,readdirSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setImmediate as tick} from 'node:timers/promises'

async function scenario(t){
  const home=realpathSync(mkdtempSync(join(tmpdir(),'oscar-plan-')))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const team=['openai','muse'].map(id=>({id,mode:'api',model:'test'}))
  const providers=async()=>team.map(({id})=>({id,name:id,modes:[{id:'api',ready:true}]}))
  const calls=[]
  const answers=[
    {tasks:[{title:'Page',goal:'Rédiger la page'}]},
    {offers:[{task:'t1',author:10,reviewer:6}],note:'HTML'},
    {offers:[{task:'t1',author:6,reviewer:10}],note:'Validation'},
    {summary:'page',files:[{path:'index.html',content:'Bonjour'}]},
    {approved:true,feedback:'OK'}
  ]
  const ask=async req=>{calls.push(req.id);return JSON.stringify(answers.shift())}
  const app=application({providers,ask,home,run})
  const brief='Un portfolio'
  const {id}=await app('create',{folder:home,name:'exemple',brief})
  await app('run',{team,id,brief,approvePlan:true})
  await tick()
  const {request}=await app('get',{id})
  assert.equal(request?.kind,'plan')
  assert.equal(calls.length,3)
  return {app,id,calls,request:request.id}
}

test('Plan à valider · aucun appel supplémentaire tant que la répartition ne convient pas',async t=>{
  const {app,id,calls,request}=await scenario(t)
  const tasks=[{id:'t1',author:'muse',reviewer:'openai'}]
  await assert.rejects(app('reply',{id,request,answer:'{}'}))
  await assert.rejects(app('planReply',{id,request:'old',tasks}))
  await assert.rejects(app('planReply',{id,request,tasks:[{...tasks[0],author:'openai'}]}))
  await assert.rejects(app('planReply',{id,request,tasks:[{...tasks[0],reviewer:'unknown'}]}))
  assert.equal(calls.length,3)
  await app('planReply',{id,request,tasks})
  await assert.rejects(app('planReply',{id,request,tasks}))
  await tick()
  const session=(await app('get',{id})).sessions[0]
  assert.equal(session.status,'approved')
  assert.deepEqual(calls,['openai','openai','muse','muse','openai'])
  assert.equal(session.tasks[0].author,'muse')
  const exported=await app('vault',{id})
  assert.ok(readdirSync(exported).some(n=>n.endsWith('Accueil.md')))
})
test('Plan à valider · arrêt sans frais de production',async t=>{
  const {app,id,calls}=await scenario(t)
  await app('cancel',{id})
  await tick()
  assert.equal(calls.length,3)
  assert.equal((await app('get',{id})).sessions[0].status,'stopped')
})
