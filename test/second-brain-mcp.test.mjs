import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {connectBrainMcp} from '../second-brain-mcp.mjs'

const schema = {type:'object',properties:{title:{type:'string'}},required:['title'],additionalProperties:false}
const tools = ['preview','append'].map(name=>({name,inputSchema:schema,outputSchema:schema}))
const config = {endpoint:'https://example.invalid/api/mcp',protocolVersion:'2025-11-25',tools}
const hello = {protocolVersion:config.protocolVersion,serverInfo:{name:'mock',version:'1'},capabilities:{tools:{}}}
const reply = (id,result,headers) => Response.json({jsonrpc:'2.0',id,result},{headers})
const denied = error => error.message.startsWith('Second Brain') && !error.message.includes('PRIVATE')
function fixture(modify,options=config) {
  const calls = []
  let closed = 0
  const connect = () => connectBrainMcp(options,{
    close(){ closed++ },
    async request(url,init) {
      const rpc = JSON.parse(init.body)
      calls.push({...rpc,url,init})
      const {id,method,params} = rpc
      const override = modify?.(rpc,calls)
      if (override) return override
      switch (method) {
        case 'initialize': return reply(id,hello)
        case 'notifications/initialized': return new Response(null,{status:202})
        case 'tools/list': return reply(id,{tools})
        case 'tools/call': return reply(id,{structuredContent:params.arguments,content:[{type:'text',text:'PRIVATE'}]})
        default: throw Error('Unexpected request')
      }
    }
  })
  return {connect,calls,get closed(){return closed}}
}

test('MCP · pagination complète avant connexion et avant chaque envoi, session et consentement limités',async()=>{
  const sid = randomUUID()
  const f = fixture(({id,method,params})=>{
    if (method === 'initialize') return reply(id,hello,{'MCP-Session-Id':sid})
    if (method === 'tools/list') return reply(id,params.cursor === 'next'
      ? {tools:[tools[1]]} : {tools:[tools[0]],nextCursor:'next'})
  })
  const mcp = await f.connect()
  await assert.rejects(mcp.call('delete',{}),denied)
  const args = {title:'Échantillon'}
  const pending = mcp.call('append',args)
  args.title = 'Changement tardif'
  await assert.rejects(mcp.call('append',{}),denied)
  assert.deepEqual(await pending,{title:'Échantillon'})
  mcp.close()
  mcp.close()
  await assert.rejects(mcp.call('preview',{}),denied)
  assert.equal(f.closed,1)
  assert.deepEqual(f.calls.map(c=>c.method),['initialize','notifications/initialized','tools/list','tools/list','tools/list','tools/list','tools/call'])
  assert.deepEqual(f.calls.map(c=>c.id),[1,undefined,2,3,4,5,6])
  for (const [i,{url,init}] of f.calls.entries()) {
    assert.equal(url,config.endpoint)
    assert.equal(init.redirect,'error')
    assert.equal(init.method,'POST')
    assert.equal(init.headers.Accept,'application/json, text/event-stream')
    assert.ok((init.headers['MCP-Session-Id'] === sid) === (i > 0))
    assert.equal(init.headers['MCP-Protocol-Version'],i ? config.protocolVersion : undefined)
  }
})

function events(data) {
  const bytes = new TextEncoder().encode(data)
  let cancelled = false
  const stream = new ReadableStream({
    start(controller){ for (const b of bytes) controller.enqueue(Uint8Array.of(b)) },
    cancel(){ cancelled = true }
  })
  return {response:new Response(stream,{headers:{'content-type':'text/event-stream; charset=utf-8'}}),cancelled:()=>cancelled}
}

test('MCP · SSE fragmenté sans fermeture de flux, UTF-8, amorce, commentaires et notification',async()=>{
  let sse
  const f = fixture(({id,method})=>{
    if (method !== 'tools/call') return
    const event = data=>'data: '+JSON.stringify(data)+'\r\n\r\n'
    sse = events(': heartbeat\r\nid: 1\r\ndata:\r\n\r\n'+
      event({jsonrpc:'2.0',method:'notifications/progress',params:{}})+
      event({jsonrpc:'2.0',id,result:{structuredContent:{title:'Sérénité 🌎'}}}))
    return sse.response
  })
  const mcp = await f.connect()
  assert.deepEqual(await mcp.call('preview',{title:'Fictif'}),{title:'Sérénité 🌎'})
  assert.equal(sse.cancelled(),true)
  mcp.close()
})

test('MCP · version, redirection, session, permissions et schémas non approuvés bloqués avant utilisation',async()=>{
  for (const modify of [
    ({id})=>reply(id,{...hello,protocolVersion:'2025-06-18'}),
    ({id})=>reply(id,{...hello,capabilities:{tools:{},resources:{}}}),
    ({id})=>reply(id,hello,{'MCP-Session-Id':'in valid'}),
    ({id})=>reply(id+1,hello),
    ()=>Response.redirect('https://example.invalid/elsewhere'),
    ({method})=>method==='notifications/initialized' && new Response('PRIVATE',{status:202}),
    ({method,id})=>method==='tools/list' && reply(id,{tools},{'MCP-Session-Id':randomUUID()}),
    ({method,id})=>method==='tools/list' && reply(id,{tools:[],nextCursor:'cycle'}),
    ({method,id,params})=>method==='tools/list' && reply(id,params.cursor
      ? {tools:[{...tools[0],name:'delete'}]} : {tools,nextCursor:'next'}),
    ...[
      [tools[0]], [tools[0],...tools],
      [{...tools[0],inputSchema:{type:'object'}},tools[1]],
      [{...tools[0],outputSchema:{type:'object'}},tools[1]],
      [{...tools[0],annotations:{destructiveHint:true}},tools[1]]
    ].map(list=>({method,id})=>method==='tools/list' && reply(id,{tools:list}))
  ]) {
    const f = fixture(modify)
    await assert.rejects(f.connect(),denied)
    assert.equal(f.closed,1)
    assert.equal(f.calls.some(c=>c.method==='tools/call'),false)
  }
  for (const change of [{tools:[]},{endpoint:'http://example.invalid/'},{protocolVersion:'unknown'}]) {
    const f=fixture(null,{...config,...change})
    await assert.rejects(f.connect(),denied)
    assert.equal(f.calls.length,0)
  }
})

test('MCP · une extension des droits après la connexion bloque même un envoi déjà préparé',async()=>{
  const f = fixture(({id,method},calls)=>method==='tools/list' && calls.length>3 &&
    reply(id,{tools:[...tools,{...tools[0],name:'more'}]}))
  const mcp = await f.connect()
  await assert.rejects(mcp.call('append',{title:'Fictif'}),denied)
  assert.equal(f.closed,1)
  assert.equal(f.calls.some(c=>c.method==='tools/call'),false)
})

test('MCP · refus, interruption ou réponse ambiguë après envoi, sans réessai ni fuite',async()=>{
  for (const result of [
    ()=>new Response('PRIVATE',{status:401}),
    ()=>{throw Error('PRIVATE')},
    id=>reply(id,{isError:true,structuredContent:{title:'PRIVATE'}}),
    id=>reply(id,{content:[{type:'text',text:'PRIVATE'}]}),
    id=>reply(id,{structuredContent:{title:'x'.repeat(262145)}}),
    id=>Response.json({jsonrpc:'2.0',id,error:{code:1,message:'PRIVATE'}}),
    ()=>events('data: {"jsonrpc":"2.0","method":"notifications/tools/list_changed"}\n\n').response,
    ()=>events('data: {"jsonrpc":"2.0","id":9,"method":"sampling/createMessage"}\n\n').response
  ]) {
    const f = fixture(({method,id})=>method==='tools/call' && result(id))
    const mcp = await f.connect()
    await assert.rejects(mcp.call('append',{title:'Fictif'}),denied)
    await assert.rejects(mcp.call('append',{title:'Fictif'}),denied)
    assert.equal(f.calls.filter(c=>c.method==='tools/call').length,1)
    assert.equal(f.closed,1)
  }
})

test('MCP · champs supplémentaires bloqués avant envoi et réponse structurée hors contrat refusée',async()=>{
  const {expectedTools} = await import('../second-brain-policy.mjs')
  const profile = {...config,tools:expectedTools('write')}
  const setup = () => fixture(({method,id})=>{
    if (method === 'tools/list') return reply(id,{tools:profile.tools})
    if (method === 'tools/call') return reply(id,{structuredContent:{created:true,requestId:randomUUID(),extra:'PRIVATE'}})
  },profile)
  const memory = {title:'Fictif',body:'Essai',requestId:randomUUID()}
  for (const change of [{other:'PRIVATE'},{body:''},{title:'x'.repeat(101)}]) {
    const f = setup(), mcp = await f.connect()
    await assert.rejects(mcp.call('oscar_create',{...memory,...change}),denied)
    assert.equal(f.calls.some(c=>c.method==='tools/call'),false)
  }
  const f = setup(), mcp = await f.connect()
  await assert.rejects(mcp.call('oscar_create',memory),denied)
  assert.equal(f.calls.filter(c=>c.method==='tools/call').length,1)
  assert.equal(f.closed,1)
})

test('MCP · la déconnexion coupe un flux actif et interdit la reprise',async()=>{
  const sse = events(': heartbeat\n\n')
  const f = fixture(({method})=>method==='tools/call' && sse.response)
  const mcp = await f.connect()
  const pending = mcp.call('preview',{title:'Fictif'})
  await new Promise(resolve=>setImmediate(resolve))
  mcp.close()
  await assert.rejects(pending,denied)
  assert.equal(sse.cancelled(),true)
  assert.equal(f.closed,1)
})
