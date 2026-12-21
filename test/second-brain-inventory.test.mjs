import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectAppMcp} from '../second-brain-inventory.mjs'
import {publishedResource} from '../second-brain-policy.mjs'

// Injected in-process transport only. No account, OAuth, DNS or HTTP client.
const endpoint='https://app.invalid/api/mcp'
const latest='2025-11-25'
const hello={protocolVersion:latest,serverInfo:{name:'PRIVATE',version:'1'},instructions:'PRIVATE',
  capabilities:{tools:{listChanged:true},resources:{},prompts:{}}}
const unknown={name:'unknown.delete',description:'PRIVATE',annotations:{destructiveHint:true},
  inputSchema:{type:'object',properties:{record_id:{examples:['PRIVATE']},force:{default:'PRIVATE'}},required:['record_id']},
  outputSchema:{type:'object',properties:{status:{description:'PRIVATE'}}}}
const reply=(id,result,headers)=>Response.json({jsonrpc:'2.0',id,result},{headers})
const refused=e=>e.message.startsWith('Second Brain')&&!e.message.includes('PRIVATE')
function fixture(t,modify=()=>{}){
  let closed=0,traffic=0
  const calls=[]
  const guard=t.mock.method(globalThis,'fetch',()=>{traffic++;throw Error('Réseau interdit')})
  const auth={
    close(){closed++},
    async request(url,opts){
      const {id,method,params}=JSON.parse(opts.body)
      calls.push({url,opts,id,method,params})
      const replacement=modify({id,method,params,opts},calls.length)
      if(replacement)return replacement
      if(method==='initialize')return reply(id,hello,{'MCP-Session-Id':'PRIVATE'})
      if(method==='notifications/initialized')return new Response(null,{status:202})
      if(method==='tools/list')return reply(id,{tools:[unknown]})
      throw Error('Méthode hors inventaire')
    }
  }
  t.after(()=>{
    guard.mock.restore()
    assert.equal(traffic,0)
    assert.ok(calls.every(c=>['initialize','notifications/initialized','tools/list'].includes(c.method)))
  })
  return {calls,get closed(){return closed},inspect:(signal,target=endpoint)=>inspectAppMcp(target,auth,{signal})}
}

for(const version of [latest,'2025-06-18','2025-03-26']){
  test('Inventaire App MCP · '+version+' · pagination, outils inconnus et noms uniquement',async t=>{
    const f=fixture(t,({method,id,params})=>{
      if(method==='initialize')return reply(id,{...hello,protocolVersion:version},{'MCP-Session-Id':'PRIVATE'})
      if(method==='tools/list'){
        if(!params.cursor)return reply(id,{tools:[unknown],nextCursor:'PRIVATE-2'})
        const packet={id,jsonrpc:'2.0',result:{tools:[{name:'read_02',inputSchema:{type:'object'}}]}}
        return new Response('data: '+JSON.stringify(packet)+'\r\n\r\n',{headers:{'content-type':'text/event-stream'}})
      }
    })
    const result=await f.inspect()
    assert.deepEqual(Object.keys(result).sort(),['close','tools','version'])
    assert.equal(result.version,version)
    assert.deepEqual(result.tools,[
      {name:'unknown.delete',inputs:['record_id','force'],required:['record_id'],outputs:['status']},
      {name:'read_02',inputs:[],required:[],outputs:[]}
    ])
    assert.doesNotMatch(JSON.stringify(result),/PRIVATE/)
    assert.deepEqual(f.calls.map(c=>c.method),['initialize','notifications/initialized','tools/list','tools/list'])
    assert.deepEqual(f.calls.map(c=>c.id),[1,undefined,2,3])
    assert.deepEqual(f.calls[0].params.capabilities,{})
    assert.equal(f.calls[0].params.protocolVersion,latest)
    assert.deepEqual(f.calls[2].params,{})
    assert.deepEqual(f.calls[3].params,{cursor:'PRIVATE-2'})
    for(const [index,{url,opts}] of f.calls.entries()){
      assert.equal(url,endpoint)
      assert.equal(opts.method,'POST')
      assert.equal(opts.credentials,'omit')
      assert.equal(opts.redirect,'error')
      assert.equal(opts.headers['MCP-Session-Id'],index?'PRIVATE':undefined)
      assert.equal(opts.headers['MCP-Protocol-Version'],index?version:undefined)
    }
    assert.equal(f.closed,0)
    result.close()
    result.close()
    assert.equal(f.closed,1)
  })
}

test('Inventaire App MCP · accès borné avant la première requête, même sur une adresse ressemblante',async t=>{
  const f=fixture(t)
  for(const url of [publishedResource+'/',publishedResource+'?other',publishedResource+'#x',
    'https://other.example.org/api/mcp','https://app.invalid.example.org/api/mcp','http://app.invalid/',
    'https://user@app.invalid/','https://app.invalid:3000/api/mcp',endpoint+'?x',endpoint+'#x']){
    await assert.rejects(f.inspect(undefined,url),refused)
  }
  assert.equal(f.calls.length,0)
  const result=await f.inspect(undefined,publishedResource)
  assert.equal(f.calls.length,3)
  assert.ok(f.calls.every(c=>c.url===publishedResource))
  result.close()
})

test('Inventaire App MCP · pas de reprise sur erreur, changement de session ou de version',async t=>{
  for(const modify of [
    ({id})=>reply(id,{...hello,protocolVersion:'2024-11-05'}),
    ({id})=>reply(id,{...hello,capabilities:{}}),
    ({id})=>reply(id+1,hello),
    ({id})=>reply(id,hello,{'MCP-Session-Id':'bad id'}),
    ({method})=>method==='notifications/initialized' && new Response('PRIVATE',{status:202}),
    ({method,id})=>method==='tools/list' && reply(id,{tools:[]},{'MCP-Session-Id':'changed'}),
    ({method,id})=>method==='tools/list' && reply(id,{tools:[]},{'MCP-Protocol-Version':'2025-03-26'}),
    ({method})=>method==='tools/list' && new Response('PRIVATE',{status:401}),
    ({method})=>method==='tools/list' && new Response('PRIVATE',{status:403}),
    ({method})=>method==='tools/list' && new Response('PRIVATE',{status:404}),
    ({method})=>method==='tools/list' && Response.redirect('https://elsewhere.invalid/'),
    ({method,id})=>method==='tools/list' && Response.json({jsonrpc:'2.0',id,error:{message:'PRIVATE'}}),
    ({method,id})=>method==='tools/list' && reply(id,{tools:[{...unknown,description:'x'.repeat(262145)}]}),
    ({method})=>method==='tools/list' && new Response('data: {"jsonrpc":"2.0","id":2,"method":"sampling/createMessage"}\n\n',
      {headers:{'Content-Type':'text/event-stream'}}),
    ()=>{throw Error('PRIVATE')}
  ]){
    const f=fixture(t,modify)
    await assert.rejects(f.inspect(),refused)
    assert.equal(f.closed,1)
    assert.ok(f.calls.length<=3)
  }
})

test('Inventaire App MCP · contrat invalide, doublons, limites et curseurs cycliques',async t=>{
  const properties=Object.fromEntries(Array.from({length:65},(_,i)=>['k'+i,{}]))
  const empty={type:'object',properties:{}}
  const tools=Array.from({length:257},(_,i)=>({name:'tool'+i,inputSchema:empty}))
  for(const list of [
    ...['<script>','x'.repeat(129),'__proto__','bad name','../tool','a\u202Eb'].map(name=>({tools:[{...unknown,name}]})),
    ...[{type:'array'},{type:'object',properties},{...empty,required:['absent']},
      {...empty,properties:{'bad field':{}}}].map(inputSchema=>({tools:[{...unknown,inputSchema}]})),
    {tools:[unknown,unknown]},{tools},{tools:[{...unknown,outputSchema:{type:'object',properties}}]},
    {tools:[],nextCursor:''},{tools:[],nextCursor:'repeat'},{tools:[],nextCursor:'x'.repeat(2049)},
    {tools:[unknown],nextCursor:'next'}
  ]){
    const f=fixture(t,({method,id})=>method==='tools/list' && reply(id,list))
    await assert.rejects(f.inspect(),refused)
    assert.equal(f.closed,1)
    assert.ok(f.calls.length<=4)
  }
  const endless=fixture(t,({method,id})=>method==='tools/list' && reply(id,{tools:[],nextCursor:'next'+id}))
  await assert.rejects(endless.inspect(),refused)
  assert.equal(endless.calls.length,18)
})

test('Inventaire App MCP · annulation avant, pendant et après découverte, délai global',async t=>{
  const before=fixture(t)
  await assert.rejects(before.inspect(AbortSignal.abort()),refused)
  assert.equal(before.calls.length,0)
  assert.equal(before.closed,1)
  const controller=new AbortController()
  let cancelled=false
  const stream=fixture(t,({method})=>method==='tools/list' && new Response(
    new ReadableStream({cancel(){cancelled=true}}),{headers:{'content-type':'text/event-stream'}}))
  const pending=stream.inspect(controller.signal)
  await new Promise(resolve=>setImmediate(resolve))
  controller.abort()
  await assert.rejects(pending,refused)
  assert.equal(stream.closed,1)
  assert.equal(cancelled,true)
  const after=fixture(t),disconnect=new AbortController()
  const result=await after.inspect(disconnect.signal)
  disconnect.abort()
  result.close()
  assert.equal(after.closed,1)
  const timeout=new AbortController()
  t.mock.method(AbortSignal,'timeout',ms=>{assert.equal(ms,15000);return timeout.signal})
  const stalled=fixture(t,()=>new Promise(()=>{}))
  const waiting=stalled.inspect()
  await new Promise(resolve=>setImmediate(resolve))
  timeout.abort()
  await assert.rejects(waiting,refused)
  assert.equal(stalled.closed,1)
  assert.equal(stalled.calls.length,1)
})
