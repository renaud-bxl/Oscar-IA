import test from 'node:test'
import assert from 'node:assert/strict'
import {samPlan,sendSam,samMock} from '../muse-sam.mjs'

const prompt='vélo rouge'
const plan=source=>samPlan({source,prompt})
const refused=/^SAM 3\.1 · paramètres ou réponse de simulation non conformes\.$/
const blocked=e=>refused.test(e.message)
const readFixture=async({path,body})=>(await samMock()('POST',path,body)).json()

for(const source of ['image','video']){
  test('SAM 3.1 · contrat simulé et coût théorique, '+source,async t=>{
    const network=t.mock.method(globalThis,'fetch',()=>assert.fail('Réseau interdit'))
    const draft=plan(source), video=source==='video'
    assert.deepEqual(draft,{
      path:'/v1/responses',usd:video?0.01:0.0025,
      body:{model:'sam-3.1',stream:false,store:false,
        input:[{type:'message',role:'user',content:[{type:'input_text',text:prompt},video?
          {type:'input_video',video_url:'https://demo.invalid/clip-24.mp4'}:
          {type:'input_image',image_url:'https://demo.invalid/studio.png'}]}]}
    })
    const reply=await readFixture(draft)
    if(video)assert.equal(reply.usage.video_frames_processed,50)
    assert.equal(reply.output[0].content[0].text.split('\n').length,video?24:1)
    const request=t.mock.fn(samMock())
    assert.deepEqual(await sendSam(request,draft),{count:2})
    assert.equal(request.mock.callCount(),1)
    assert.deepEqual(request.mock.calls[0].arguments,['POST',draft.path,draft.body])
    assert.equal(network.mock.callCount(),0)
  })
}

test('SAM 3.1 · aucun média libre, paramètre ou coût modifié avant le transport',async t=>{
  for(const prompt of [null,'','  ','vélo\nvoiture','vélo, bus','https://demo.invalid','/tmp/studio.png',
    'vélo\u202e','x'.repeat(81)])assert.throws(()=>samPlan({source:'image',prompt}),blocked)
  assert.throws(()=>plan('file'),blocked)
  const request=t.mock.fn(samMock())
  for(const change of [
    p=>{p.path='/v1/files'},p=>{p.usd=0},p=>{p.body.store=true},
    p=>{p.body.input[0].content[1].image_url='https://other.invalid/image.png'},
    p=>{p.body.input[0].content[1].file_id='autre'},p=>{p.body.tools=[{}]}
  ]){
    const draft=plan('image')
    change(draft)
    await assert.rejects(sendSam(request,draft),blocked)
  }
  assert.equal(request.mock.callCount(),0)
})

test('SAM 3.1 · aucune détection, images manquantes et identifiants non consécutifs',async()=>{
  const draft=plan('video'), reply=await readFixture(draft)
  const block=reply.output[0].content[0], frames=block.text.split('\n')
  const request=async()=>Response.json(reply)
  block.text=[frames[0],frames[14],frames[23]].join('\n')
  assert.deepEqual(await sendSam(request,draft),{count:2})
  block.text=''
  assert.deepEqual(await sendSam(request,draft),{count:0})
})

test('SAM 3.1 · erreurs, données incohérentes et réponses trop longues restent locales',async()=>{
  const draft=plan('video'), valid=await readFixture(draft)
  for(const change of [
    r=>{r.status='incomplete'},r=>{r.model='autre'},r=>{r.usage.video_frames_processed=24},
    r=>{r.output=[]},r=>{r.output[0].content[0].type='refusal'},
    ...[s=>s.replace('<0f>','<24f>'),s=>s.replace(',3<|box',',0<|box'),
      s=>s.replace('x1=0','x1=99'),s=>s.replace('<|mask','<|info'),s=>s+'DEMO',
      ()=>'https://other.invalid/'].map(edit=>r=>{const b=r.output[0].content[0];b.text=edit(b.text)})
  ]){
    const bad=structuredClone(valid)
    change(bad)
    await assert.rejects(sendSam(async()=>Response.json(bad),draft),blocked)
  }
  for(const reply of [
    ()=>Response.redirect('https://other.invalid/'),()=>new Response('DEMO',{status:403}),
    ()=>new Response(JSON.stringify(valid)),()=>Response.json('x'.repeat(256*1024)),
    ()=>{throw Error('DEMO')}
  ])await assert.rejects(sendSam(reply,draft),blocked)
})
