import test from 'node:test'
import assert from 'node:assert/strict'
import {imagePlan,imageMock,sendImage} from '../muse-image.mjs'

const prompt='Un décor de studio, fond bleu et lumière diffuse.'
const edit={source:'edit',prompt:'Modifier le fond de @Image1.'}

test('Muse Image · création et retouche en mémoire, coût et contenu exacts',async()=>{
  const plan=imagePlan({prompt,size:'1080x1920',n:3})
  assert.deepEqual(plan,{path:'/v1/images/generations',usd:0.03,body:{
    model:'muse-image-2.0',prompt,size:'1080x1920',n:3,output_format:'webp',response_format:'b64_json'
  }})
  const change=imagePlan(edit)
  assert.equal(change.path,'/v1/images/edits')
  assert.deepEqual(change.body.images,[{file_id:'file-oscar-demo'}])
  assert.equal(change.usd,0.01)
  const requests=[]
  const mock=imageMock()
  const request=async(...args)=>{requests.push(args);return mock(...args)}
  assert.deepEqual(await sendImage(request,plan),{count:3})
  assert.deepEqual(await sendImage(request,change),{count:1})
  assert.deepEqual(requests,[['POST',plan.path,plan.body],['POST',change.path,change.body]])
})

test('Muse Image 1 · recherche et exécution désactivées en génération comme en édition',async()=>{
  for(const source of ['none','edit']){
    const plan=imagePlan({prompt,model:'muse-image-1.0',source,n:10})
    assert.deepEqual(plan.body.tool_enablement,{enable_image_search:false,enable_web_search:false,enable_shell:false})
    assert.equal(plan.usd,0.10)
    assert.deepEqual(await sendImage(imageMock(),plan),{count:10})
  }
})

test('Muse Image · bornes de cadrage, format, quantités et référence fictive unique',()=>{
  for(const size of ['auto','512x512','2144x2144','1080x1350','1920x1080','1280x720','720x1280','1024x256']){
    assert.equal(imagePlan({prompt,size}).body.size,size)
  }
  for(const invalid of [
    {prompt:' '},{prompt:'x'.repeat(4001)},{prompt:'\u202e'},{model:'other'},{n:0},{n:11},{n:1.2},{n:'1'},
    {size:'16x9'},{size:'1000x241'},{size:'2150x2150'},{size:'512X512'},{size:['auto']},
    {source:'upload'},{images:[]},{path:'/v1/files'},{prompt:'@Image1'},
    {...edit,prompt:'@Image2'},{...edit,prompt:'@Image1 '.repeat(11)},{...edit,model:'muse-image-1.0'}
  ])assert.throws(()=>imagePlan({prompt,...invalid}),/Muse Image/)
})

test('Muse Image · blocage des adresses, options, coûts et références modifiés avant le transport',async()=>{
  let attempts=0
  for(const mutate of [
    p=>p.path='/v1/files',p=>p.usd=0,p=>p.body.n=3,p=>p.body.images[0].file_id='autre',
    p=>p.body.images.push({image_url:'https://example.invalid/'}),p=>p.body.tool_enablement={enable_shell:true}
  ]){
    const plan=imagePlan(edit)
    mutate(plan)
    await assert.rejects(sendImage(()=>{attempts++},plan),/Muse Image/)
  }
  assert.equal(attempts,0)
})

test('Muse Image · erreur locale générique, pas de réessai ni de restitution des données brutes',async()=>{
  const plan=imagePlan({prompt})
  const valid=await (await imageMock()('POST',plan.path,plan.body)).json()
  for(const response of [
    ()=>{throw Error(prompt)},
    ()=>Response.json({error:prompt},{status:429}),
    ()=>Response.redirect('https://example.invalid/'),
    ()=>Response.json({data:[]}),
    ()=>Response.json({data:[...valid.data,...valid.data]}),
    ()=>Response.json({data:[{b64_json:Buffer.from(prompt).toString('base64')}]}),
    ()=>Response.json({data:[{...valid.data[0],url:'https://example.invalid/'}]}),
    ()=>Response.json(valid,{headers:{'content-length':String(40*1024*1024)}}),
    ()=>new Response(prompt,{headers:{'content-type':'application/json'}})
  ]){
    let attempts=0
    await assert.rejects(sendImage(()=>{attempts++;return response()},plan),
      err=>err.message==='Muse Image · réponse indisponible ou incompatible.')
    assert.equal(attempts,1)
  }
})
