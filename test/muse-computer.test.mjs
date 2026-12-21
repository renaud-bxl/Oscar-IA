import test from 'node:test'
import assert from 'node:assert/strict'
import {describeProposal,computerPlan,simulateComputer} from '../muse-computer.mjs'
import {museLab} from '../muse.mjs'
import policy from '../desktop/policy.cjs'
import {application} from '../core.mjs'

test('Wonder · une seule illustration inerte, aucune commande exécutable',async t=>{
  const net=t.mock.method(globalThis,'fetch',()=>{throw Error('Réseau interdit')})
  const m=museLab()
  const {session}=await m.handle('museOpen',{simulation:true})
  const options={session,kind:'computer'}
  for(const injection of [{snapshot:'Fictif'},{target:'test'},{driver:true},{screenshots:[]},{actions:[]}]){
    await assert.rejects(m.handle('musePreview',{...options,...injection}))
  }
  const {ref,cost,body}=await m.handle('musePreview',options)
  assert.equal(body.model,'muse-wonder-1.0')
  assert.deepEqual(body.tools,[{type:'computer'}])
  assert.equal(cost.usd,0.01424)
  const result=await m.handle('museCommit',{session,ref,confirmedContent:true,confirmedCost:true,usd:cost.usd,scope:cost.scope})
  assert.deepEqual(result,{kind:'computer',simulation:true,proposal:'preview-only',executed:false})
  for(const action of ['museApply','museCapture','museExecute','museAcknowledge','observe','perform','windows']){
    assert.throws(()=>policy.validate(action,{}))
    await assert.rejects(m.handle(action,{session}))
  }
  m.close()
  assert.equal(net.mock.callCount(),0)
})

test('Wonder · vérifications en attente, lot, autre cible, saisie et capture toujours refusés',()=>{
  const plan=computerPlan()
  assert.deepEqual(simulateComputer(plan),{proposal:'preview-only',executed:false})
  plan.body.input[0].content[1].image_url='https://example.invalid/'
  assert.throws(()=>simulateComputer(plan))
  const item={type:'computer_call',id:'cc_demo',call_id:'call_demo',status:'completed',
    pending_safety_checks:[],actions:[{type:'click',button:'left',x:320,y:180}]}
  for(const changes of [{actions:[...item.actions,...item.actions]},{pending_safety_checks:[{id:'review'}]},
    {pending_safety_checks:undefined},{acknowledged_safety_checks:[]},{actions:[{type:'screenshot'}]},
    {actions:[{...item.actions[0],x:321}]},{actions:[{type:'type',text:'Exemple'}]},{actions:[{type:'keypress',keys:['Enter']}]}]){
    assert.throws(()=>describeProposal([{...item,...changes}]))
  }
  assert.throws(()=>describeProposal([item,item]))
})

test('Le pilote classique refuse Muse avant de traiter un aperçu, même si un catalogue le propose',async()=>{
  let called=false
  const handle=application({providers:async()=>[{id:'muse',name:'Muse',modes:[{id:'api',ready:true}]}],
    ask:async()=>{called=true;return '{}'}})
  await assert.rejects(handle('pilotPlan',{agent:{id:'muse',mode:'api',model:'muse-wonder-1.0'},
    goal:'Test',snapshot:'[1] Maquette',lang:'fr'}),/Muse/)
  assert.equal(called,false)
})
