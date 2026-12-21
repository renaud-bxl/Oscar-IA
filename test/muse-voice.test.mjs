import test from 'node:test'
import assert from 'node:assert/strict'
import {voicePlan,voiceMock,sendVoice} from '../muse-voice.mjs'

const refused = {message:'Muse · simulation vocale refusée.'}

test('Muse · transcription et conversation fictives, prix et données distincts',async t=>{
  let traffic = 0
  for (const name of ['fetch','WebSocket']) {
    if (typeof globalThis[name] === 'function') t.mock.method(globalThis,name,()=>{traffic++;throw Error()})
  }
  const asr = voicePlan({kind:'transcribe'}), live = voicePlan({kind:'realtime'})
  assert.equal(asr.path,'/v1/asr/transcribe')
  assert.equal(asr.usd,0.0006)
  assert.equal(asr.seconds,12)
  assert.equal(asr.body.request.audioEncoding,'WAV')
  assert.equal(live.path,'/v1/voice/realtime')
  assert.equal(live.usd,0.004)
  assert.equal(live.seconds,12)
  assert.equal(live.body.closeAfterMs,12000)
  assert.doesNotMatch(JSON.stringify([asr,live]),/authorization|token|key|delegation|tools|https?:|wss:|file:/i)
  const request = voiceMock()
  assert.deepEqual(await sendVoice(request,structuredClone(asr)),{text:asr.body.audio.phrase})
  assert.deepEqual(await sendVoice(request,structuredClone(live)),{text:'Le format 9:16 convient à une vidéo verticale.'})
  assert.equal(traffic,0)
})

test('Muse · durée, coût, source, chemin et délégation immuables avant la simulation',async()=>{
  for (const options of [null,{kind:'other'},{kind:'transcribe',audio:'local'},{kind:'realtime',seconds:120}])
    assert.throws(()=>voicePlan(options),refused)
  let calls = 0
  for (const change of [
    p=>{p.usd=0}, p=>{p.seconds=40}, p=>{p.path='/v1/responses'},
    p=>{p.body.closeAfterMs++}, p=>{p.body.input.fixture='other'},
    p=>{p.body.handshake.session.delegation={type:'RESPONSES'}}
  ]) {
    const plan = voicePlan({kind:'realtime'})
    change(plan)
    await assert.rejects(sendVoice(()=>calls++,plan),refused)
  }
  assert.equal(calls,0)
})

test('Muse · session vocale bornée, incomplète, réordonnée ou refusée',async()=>{
  const plan = voicePlan({kind:'realtime'})
  for (const change of [
    s=>{s.elapsedMs++},s=>{s.closeCode=1008},s=>{s.events.at(-1).atMs=13000},
    s=>{s.events.reverse()},s=>{s.events.pop()},s=>{s.events.push(s.events.at(-1))},
    s=>{s.events[1].event.type='error'},
    s=>{s.events[2].event={type:'delegation',message:{type:'delegation'}}},
    s=>{s.events.at(-1).event.message.transcript='https://invalid.invalid'}
  ]) {
    const reply = await voiceMock()('WS',plan.path,plan.body)
    change(reply)
    await assert.rejects(sendVoice(async()=>reply,plan),refused)
  }
})

test('Muse · erreurs de transcription filtrées sans relance',async()=>{
  const plan = voicePlan({kind:'transcribe'})
  for (const response of [
    ()=>{throw Error('détail confidentiel')},
    ()=>Response.json({error:'détail confidentiel'},{status:429}),
    ()=>Response.json({audioDurationMs:12001,turns:[],transcript:'Autre durée'}),
    ()=>Response.json({audioDurationMs:12000,turns:[],transcript:''}),
    ()=>Response.json({audioDurationMs:12000,turns:[],transcript:'data:audio/wav;base64,'})
  ]) {
    let calls=0
    await assert.rejects(sendVoice(async()=>{calls++;return response()},plan),refused)
    assert.equal(calls,1)
  }
})
