import test from 'node:test'
import assert from 'node:assert/strict'
import {museLab,museActions} from '../muse.mjs'

const prompt='Un décor en papier'
const chat={kind:'chat',prompt,model:'muse-spark-1.3',maxOutput:256,turns:[]}
const image={kind:'image',prompt,model:'muse-image-2.0',source:'none',size:'auto',n:3}
const video={kind:'video',prompt,ratio:'9:16',duration:10,source:'continue'}
const sam={kind:'sam',source:'video',prompt:'montgolfière'}
const modes=[chat,image,video,{kind:'computer'},{kind:'transcribe'},{kind:'realtime'},sam]
const refused=e=>e.message.startsWith('Muse · demande refusée.') && !e.message.includes('PRIVATE')

async function fixture(t){
  let now=0,attempts=0
  t.mock.method(globalThis,'fetch',()=>{attempts++;throw Error('Réseau interdit')})
  const lab=museLab({clock:()=>now})
  t.after(()=>{lab.close();assert.equal(attempts,0)})
  const open=()=>lab.handle('museOpen',{simulation:true})
  const {session,simulation}=await open()
  assert.equal(simulation,true)
  const call=(action,args={})=>lab.handle(action,{session,...args})
  const preview=spec=>call('musePreview',spec)
  const commit=({ref,cost},changes={})=>call('museCommit',{ref,usd:cost.usd,scope:cost.scope,
    confirmedContent:true,confirmedCost:true,...changes})
  return {lab,session,open,call,preview,commit,advance:ms=>{now+=ms}}
}

test('Muse · ouverture explicite en simulation, actions et entrées fermées',async t=>{
  const {lab,session,preview,commit,call}=await fixture(t)
  assert.deepEqual([...museActions].sort(),['museClose','museCommit','museDiscard','museDownload',
    'museOpen','musePoll','musePreview'])
  for(const params of [{},{simulation:false},{simulation:1},{simulation:true,account:'PRIVATE'}]){
    await assert.rejects(lab.handle('museOpen',params),refused)
  }
  for(const action of ['museLogin','museFetch','museGenerate','sbConnect','run']){
    await assert.rejects(call(action),refused)
  }
  for(const source of modes){
    for(const injection of [{endpoint:'https://example.invalid'},{secondBrain:{}},{apiKey:'PRIVATE'},
      {tools:[]},{session:session+'x'},{kind:'__proto__'},{kind:'other'},{prompt:'Bearer PRIVATE'}]){
      await assert.rejects(preview({...source,...injection}),refused)
    }
    const draft=await preview(source)
    await assert.rejects(commit(draft,{body:{prompt:'PRIVATE'}}),refused)
  }
  await call('museClose')
  await assert.rejects(preview(chat),refused)
  await assert.rejects(call('musePoll'),refused)
})

for(const spec of modes){
  test('Muse · '+spec.kind+' · contenu et coût confirmés séparément, accord à usage unique',async t=>{
    const {preview,commit}=await fixture(t)
    const draft=await preview(spec)
    assert.equal(draft.simulation,true)
    assert.equal(draft.kind,spec.kind)
    assert.equal(draft.cost.currency,'USD')
    assert.ok(draft.cost.usd>0)
    for(const changes of [{confirmedContent:false},{confirmedCost:false},{confirmedContent:1},
      {confirmedCost:'true'},{ref:'autre'}])await assert.rejects(commit(draft,changes),refused)
    for(const changes of [{usd:0},{scope:'other'}]){
      const bad=await preview(spec)
      await assert.rejects(commit(bad,changes),refused)
      await assert.rejects(commit(bad),refused)
    }
    const current=await preview(spec)
    const results=await Promise.allSettled([commit(current),commit(current)])
    assert.deepEqual(results.map(r=>r.status),['fulfilled','rejected'])
    assert.equal(results[0].value.simulation,true)
    assert.equal(results[0].value.kind,spec.kind)
    await assert.rejects(commit(current),refused)
  })
}

test('Muse · expiration, modification, abandon et changement de session annulent l’accord',async t=>{
  const {advance,preview,commit,call,open,lab}=await fixture(t)
  const expired=await preview(chat)
  advance(300000)
  await assert.rejects(commit(expired),refused)
  const first=await preview(video)
  const next=await preview(image)
  await assert.rejects(commit(first),refused)
  await call('museDiscard',{ref:next.ref})
  await assert.rejects(commit(next),refused)
  const draft=await preview(sam)
  await assert.rejects(preview({...image,n:0}),refused)
  await assert.rejects(commit(draft),refused)
  const old=await preview(chat)
  const {session}=await open()
  await assert.rejects(commit(old),refused)
  await assert.rejects(commit(old,{session}),refused)
  lab.close()
  await assert.rejects(lab.handle('musePreview',{session,...chat}),refused)
})

test('Muse · aucune reprise implicite du chat, historique exact et limité à sa session',async t=>{
  const {open,lab,preview,commit}=await fixture(t)
  const draft=await preview(chat)
  draft.body.input[0].content[0].text='Modification après aperçu'
  const {turn:first}=await commit(draft)
  assert.equal(first.prompt,prompt)
  const second=await preview({...chat,prompt:'Deuxième essai'})
  assert.equal(second.body.input.length,1)
  assert.equal(second.body.store,false)
  assert.equal(second.cost.scope,'estimate')
  assert.equal(second.cost.usd,(125*second.cost.inputTokens+425*chat.maxOutput)/100_000_000)
  const {turn:other}=await commit(second)
  const selected=await preview({...chat,prompt:'Encore',turns:[first.id]})
  assert.deepEqual(selected.body.input.map(m=>[m.role,m.content[0].text]),
    [['user',first.prompt],['assistant',first.answer],['user','Encore']])
  assert.ok(!JSON.stringify(selected.body).includes(other.prompt))
  for(const turns of [[first.id,first.id],['absent']])await assert.rejects(preview({...chat,turns}),refused)
  const {session}=await open()
  await assert.rejects(lab.handle('musePreview',{...chat,turns:[first.id],session}),refused)
})

test('Muse · coûts des médias, silence inclus et suppléments de délégation séparés',async t=>{
  const {preview}=await fixture(t)
  assert.equal((await preview(image)).cost.usd,0.03)
  assert.equal((await preview({...image,source:'edit',n:1})).cost.usd,0.01)
  assert.equal((await preview(sam)).cost.usd,0.01)
  assert.equal((await preview({...sam,source:'image'})).cost.usd,0.0025)
  assert.equal((await preview({kind:'transcribe'})).cost.usd,0.0006)
  const realtime=await preview({kind:'realtime'})
  assert.deepEqual(realtime.cost,{usd:0.004,currency:'USD',scope:'session-only',seconds:12,
    includesSilence:true,delegation:false,extraModelTokensBilledSeparately:true,extraUsdPerSearch:0.0025})
  assert.equal(realtime.body.handshake.session.delegation,undefined)
  await assert.rejects(preview({kind:'realtime',delegation:true}),refused)
})

test('Muse · création vidéo, suivi et contrôle du contenu uniquement sur demande',async t=>{
  const {preview,commit,call}=await fixture(t)
  for(const source of ['none','edit','continue']){
    const {cost}=await preview({...video,source})
    assert.deepEqual(cost,{usd:source==='none'?0.8:1.28,currency:'USD',scope:'request',
      inputSeconds:source==='none'?0:6,outputSeconds:10})
  }
  const draft=await preview(video)
  await assert.rejects(call('musePoll'),refused)
  await assert.rejects(call('museDownload'),refused)
  assert.deepEqual(await commit(draft),{simulation:true,kind:'video',status:'queued'})
  await assert.rejects(call('museDownload'),refused)
  await assert.rejects(call('musePoll',{id:'autre'}),refused)
  const another=await preview(chat)
  await assert.rejects(call('musePoll'),refused)
  await call('museDiscard',{ref:another.ref})
  for(const status of ['in_progress','completed'])assert.deepEqual(await call('musePoll'),{simulation:true,status})
  await assert.rejects(call('musePoll'),refused)
  await assert.rejects(call('museDownload',{url:'https://example.invalid/'}),refused)
  assert.deepEqual(await call('museDownload'),{simulation:true,bytes:20})
  await assert.rejects(call('museDownload'),refused)
})
