import test from 'node:test'
import assert from 'node:assert/strict'
import {videoPlan,createVideo,pollVideo,downloadVideo,videoMock} from '../muse-video.mjs'

const sample={prompt:'Un mobile en papier tourne au soleil.',ratio:'9:16',duration:10,source:'none'}
const plan=()=>videoPlan(sample)
const safeFailure=e=>e.message.startsWith('Muse Video 2') && !e.message.includes('PRIVATE')

test('Muse Video · six formats et coût distinct des entrées vidéo',()=>{
  for(const ratio of ['16:9','9:16','4:3','3:4','1:1','21:9']){
    const body={model:'muse-video-2.0',ratio,duration:10,resolution:'720p',prompt:sample.prompt}
    assert.deepEqual(videoPlan({...sample,ratio}),{path:'/v1/videos',body,usd:0.80,inputSeconds:0})
    for(const source of ['continue','edit']){
      const clip={video_id:'video_demo_source'}
      const reference=source==='edit'?{reference_videos:[clip]}:{previous_video:clip}
      assert.deepEqual(videoPlan({...sample,ratio,source}),
        {path:'/v1/videos',body:{...body,...reference},usd:1.28,inputSeconds:6})
    }
  }
  assert.equal(videoPlan({...sample,duration:4}).usd,0.32)
  assert.equal(videoPlan({...sample,duration:30,source:'edit'}).usd,2.88)
})

test('Muse Video · bornes et références refusées avant création',async()=>{
  for(const change of [{ratio:'1080p'},{duration:3},{duration:31},{duration:6.5},{duration:'8'},
    {prompt:' '},{prompt:'x'.repeat(4001)},{prompt:'@Audio1'},{prompt:'@Image1'},
    {prompt:'@Video1',source:'continue'},{prompt:'@Video2',source:'edit'},{source:'upload'},
    {reference_images:[]},{video_url:'https://example.invalid/'},{inputSeconds:0}]){
    assert.throws(()=>videoPlan({...sample,...change}),safeFailure)
  }
  let calls=0
  for(const change of [{path:'/other'},{usd:0},{inputSeconds:1},{body:{...plan().body,duration:30}},
    {body:{...plan().body,reference_videos:[{video_id:'autre'}]}},{body:{...plan().body,extra:'PRIVATE'}}]){
    await assert.rejects(createVideo(()=>{calls++},{...plan(),...change}),safeFailure)
  }
  assert.equal(calls,0)
})

test('Muse Video · une création, deux contrôles à la demande, contenu simulé, aucun réseau',async t=>{
  let network=0
  t.mock.method(globalThis,'fetch',()=>{network++;throw Error()})
  const mock=videoMock(), calls=[]
  const request=async(...args)=>{calls.push(args);return mock(...args)}
  const p=videoPlan({...sample,prompt:'Change les couleurs de @Video1.',source:'edit'})
  const queued=await createVideo(request,p)
  assert.equal(queued.status,'queued')
  assert.deepEqual(calls,[['POST',p.path,p.body]])
  const path=p.path+'/'+queued.id
  await assert.rejects(downloadVideo(request,queued),safeFailure)
  await assert.rejects(pollVideo(videoMock(),queued),safeFailure)
  const running=await pollVideo(request,queued)
  assert.deepEqual(running,{id:queued.id,status:'in_progress'})
  const done=await pollVideo(request,running)
  assert.deepEqual(done,{id:queued.id,status:'completed'})
  await assert.rejects(pollVideo(request,done),safeFailure)
  assert.deepEqual(await downloadVideo(request,done),{bytes:20})
  assert.deepEqual(calls.slice(1),[['GET',path,undefined],['GET',path,undefined],['GET',path+'/content',undefined]])
  assert.equal(network,0)
})

test('Muse Video · liaison de la tâche, aucune relance ou erreur confidentielle',async()=>{
  const queued=await createVideo(videoMock(),plan())
  const reply=changes=>async()=>Response.json({...queued,model:'muse-video-2.0',object:'video',...changes})
  const denied=await pollVideo(reply({status:'failed',error:{message:'PRIVATE',retryable:true}}),queued)
  assert.deepEqual(denied,{id:queued.id,status:'failed'})
  let calls=0
  const unavailable=async()=>{calls++;throw Error('PRIVATE')}
  await assert.rejects(pollVideo(unavailable,denied),safeFailure)
  await assert.rejects(downloadVideo(unavailable,denied),safeFailure)
  await assert.rejects(pollVideo(unavailable,{...queued,id:'../videos'}),safeFailure)
  assert.equal(calls,0)
  await assert.rejects(createVideo(unavailable,plan()),safeFailure)
  assert.equal(calls,1)
  for(const change of [{id:queued.id+'/other'},{id:(await createVideo(videoMock(),plan())).id},
    {model:'autre'},{status:'unknown'},{object:'file'}]){
    await assert.rejects(pollVideo(reply(change),queued),safeFailure)
  }
  await assert.rejects(createVideo(reply({size:'1280x720',seconds:'10'}),plan()),safeFailure)
  await assert.rejects(createVideo(reply({size:'720x1280',seconds:'11'}),plan()),safeFailure)
})

test('Muse Video · réponse hors limites, redirection et faux MP4 refusés',async()=>{
  const done={...await createVideo(videoMock(),plan()),status:'completed'}
  const file=(bytes,headers={})=>async()=>new Response(bytes,{headers:{'Content-Type':'video/mp4',...headers}})
  for(const request of [file('PRIVATE'),file('PRIVATE'.repeat(4)),file('x',{'Content-Length':'999999999'}),
    async()=>Response.redirect('https://example.invalid/'),async()=>Response.json({error:'PRIVATE'},{status:429})]){
    await assert.rejects(downloadVideo(request,done),safeFailure)
  }
  await assert.rejects(createVideo(async()=>Response.json({error:'x'.repeat(65537)}),plan()),safeFailure)
})
