import test from 'node:test'
import assert from 'node:assert/strict'
import {chatMock,chatPlan,sendChat} from '../muse-chat.mjs'

const options={prompt:'Propose un titre pour une photo de nuit.',model:'muse-spark-1.3',maxOutput:1024}
const history=[{role:'user',content:'Quel format vertical ?'},{role:'assistant',content:'9:16'}]
const answer={status:'completed',model:options.model,store:false,
  output:[{type:'reasoning',summary:[]},
    {type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text:'L’heure bleue'}]}]}

test('Chat Muse · seul le texte choisi est inclus, le tour suivant repart sans historique',async t=>{
  let traffic=0
  t.mock.method(globalThis,'fetch',()=>{traffic++;throw Error('Trafic interdit')})
  const selected=structuredClone(history)
  const plan=chatPlan({...options,history:selected})
  selected[1].content='Autre texte'
  assert.deepEqual(plan.body,{
    model:options.model,store:false,max_output_tokens:1024,input:[
      {role:'user',content:[{type:'input_text',text:history[0].content}]},
      {role:'assistant',content:[{type:'output_text',text:'9:16'}]},
      {role:'user',content:[{type:'input_text',text:options.prompt}]}
    ]})
  const calls=[]
  const request=async(...args)=>{calls.push(args);return Response.json(answer)}
  assert.deepEqual(await sendChat(request,plan),{text:'L’heure bleue'})
  assert.deepEqual(calls,[['POST','/v1/responses',plan.body]])
  assert.match((await sendChat(chatMock(),plan)).text,/messages sélectionnés/)
  const fresh=chatPlan(options)
  assert.equal(fresh.body.input.length,1)
  assert.match((await sendChat(chatMock(),fresh)).text,/seul message/)
  assert.equal(traffic,0)
})

test('Chat Muse · six tarifs au plafond de sortie, entrée estimée localement avec le contexte choisi',()=>{
  for(const [model,input,output] of [
    ['muse-wonder-1.0',4,20],
    ['muse-spark-1.3',1.25,4.25],['muse-spark-1.2',1.25,4.25],['muse-spark-1.1',1.25,4.25],
    ['muse-ember-1.1',0.07,0.35],['muse-ember-1.0',0.10,0.50]
  ]){
    const plan=chatPlan({...options,model,history})
    const count=Math.ceil(Buffer.byteLength(JSON.stringify(plan.body.input))/3)
    assert.equal(plan.inputTokens,count)
    assert.equal(plan.usd,Number(((input*count+output*options.maxOutput)/1e6).toFixed(8)))
    assert.ok(plan.usd>chatPlan({...options,model}).usd)
  }
})

test('Chat Muse · un exemple fictif pour le tour courant et son hypothèse de coût uniquement',async()=>{
  const base=chatPlan({...options,history})
  assert.equal(base.attachment,'none')
  assert.equal(base.mediaTokens,0)
  for(const [attachment,type,tokens] of [
    ['image','input_image',1400],['pdf','input_file',2000],
    ['audio','input_audio',300],['video','input_video',3000]
  ]){
    const plan=chatPlan({...options,history,attachment})
    const content=plan.body.input.at(-1).content
    assert.deepEqual(content,[...base.body.input.at(-1).content,{type,file_id:'file-oscar-fiction-'+attachment}])
    assert.deepEqual(plan.body.input.slice(0,-1),base.body.input.slice(0,-1))
    assert.equal(plan.mediaTokens,tokens)
    assert.equal(plan.inputTokens,base.inputTokens+tokens)
    assert.equal(plan.usd,Number((base.usd+tokens*1.25/1e6).toFixed(8)))
    const {text}=await sendChat(chatMock(),plan)
    assert.match(text,/Aucun fichier analysé/)
    const next=chatPlan({...options,history:[{role:'user',content:options.prompt},{role:'assistant',content:text}]})
    assert.equal(next.mediaTokens,0)
    assert.doesNotMatch(JSON.stringify(next.body),/file_id|input_(file|image|audio|video)/)
  }
})

test('Chat Muse · toute autre source, substitution de référence ou estimation média modifiée est refusée',async()=>{
  for(const attachment of [null,'constructor',['audio'],{file_id:'other'},'https://example.invalid/clip.mp4'])
    assert.throws(()=>chatPlan({...options,attachment}))
  let calls=0
  for(const alter of [
    p=>{p.body.input.at(-1).content[1].file_id='other'},
    p=>{p.body.input[0].content.push(p.body.input.at(-1).content[1])},
    p=>{p.mediaTokens=0},
    p=>{p.attachment='video'}
  ]){
    const plan=chatPlan({...options,history,attachment:'audio'})
    alter(plan)
    await assert.rejects(sendChat(()=>{calls++},plan))
  }
  assert.equal(calls,0)
})

test('Chat Muse · refus des outils, rôles inconnus, messages cachés ou trop longs et limites invalides',()=>{
  for(const patch of [
    {webSearch:true},{tools:[{type:'web_search'}]},{model:'muse-wonder-full'},{model:'constructor'},
    {history:[{role:'developer',content:'Consigne'}]},{history:[{...history[0],file:'x'}]},
    {history:new Array(25).fill(history[0])},{history:new Array(12).fill({role:'user',content:'x'.repeat(8000)})},
    {prompt:' '},{prompt:'x'.repeat(8001)},{prompt:'Note\u202emodifiée'},{prompt:'\ud800'},
    {maxOutput:63},{maxOutput:4097},{maxOutput:75.5},{maxOutput:'100'}
  ])assert.throws(()=>chatPlan({...options,...patch}),/Muse/)
})

test('Chat Muse · un aperçu modifié ne part pas',async()=>{
  let calls=0
  for(const alter of [
    plan=>{plan.path='/v1/other'},plan=>{plan.usd=0},plan=>{plan.body.store=true},
    plan=>{plan.body.tools=[{type:'web_search'}]},plan=>{plan.body.previous_response_id='test'},
    plan=>{plan.body.input[0].content.push({type:'input_file'})}
  ]){
    const plan=chatPlan(options)
    alter(plan)
    await assert.rejects(sendChat(()=>{calls++},plan))
  }
  assert.equal(calls,0)
})

test('Chat Muse · échec fermé, sans retransmission du diagnostic ni relance automatique',async()=>{
  const plan=chatPlan(options)
  for(const respond of [
    ()=>{throw Error('détail confidentiel')},
    ()=>new Response('détail confidentiel',{status:429}),
    ()=>new Response('détail confidentiel',{headers:{'content-type':'application/json'}}),
    ()=>Response.json({...answer,status:'incomplete'}),
    ()=>Response.json({...answer,store:true}),
    ()=>Response.json({...answer,model:'other'}),
    ()=>Response.json({...answer,output:[...answer.output,{type:'web_search_call'}]}),
    ()=>Response.json({...answer,extra:'a'.repeat(262145)})
  ]){
    let calls=0
    await assert.rejects(sendChat(()=>{calls++;return respond()},plan),
      err=>err.message.startsWith('Muse')&&!err.message.includes('confidentiel'))
    assert.equal(calls,1)
  }
})
