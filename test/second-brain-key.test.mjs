import test from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {keySandbox,keyTestServer} from '../second-brain-key.mjs'

const origin='https://brain-fixture.invalid/'
const request=(path='search',data={query:'Studio'})=>new Request(origin+path,{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
const note=()=>({title:'Palette',body:'Bleu nuit et cuivre.',requestId:randomUUID()})
const connect=f=>f.send(request('connect',{}))
const refused=e=>e.message.startsWith('Second Brain')&&!e.message.includes('PRIVATE')
test.beforeEach(t=>{
  const fetch=t.mock.method(globalThis,'fetch',()=>{throw Error('Réseau interdit')})
  t.after(()=>assert.equal(fetch.mock.callCount(),0))
})

test('Clé simulée · refus sans preuve, avec une autre référence et après révocation',async()=>{
  const f=keyTestServer()
  for(const proof of [undefined,null,{},Object.freeze(Object.create(null))]){
    assert.equal((await f.receive(request('connect',{}),proof)).status,401)
    assert.equal((await f.receive(request(),proof)).status,401)
    assert.equal((await f.receive(request('remember',note()),proof)).status,401)
  }
  assert.equal((await f.send(request())).status,403)
  assert.equal((await f.send(request('remember',note()))).status,403)
  assert.equal((await connect(f)).status,200)
  assert.equal((await f.send(request())).status,200)
  const pending=f.send(request('remember',note()))
  f.revoke()
  assert.equal((await pending).status,401)
  assert.equal((await f.send(request())).status,401)
  assert.equal((await f.send(request('remember',note()))).status,401)
})

test('Clé simulée · seuls connect, search et remember sont reconnus dans le double HTTP',async()=>{
  const f=keyTestServer()
  await connect(f)
  for(const path of ['delete','read','list','search?other','remember/','tools/call']){
    assert.equal((await f.send(request(path))).status,403)
  }
  assert.equal((await f.send(new Request(origin+'search'))).status,403)
  assert.equal((await f.send(new Request('https://other.invalid/search',{method:'POST'}))).status,403)
  assert.equal((await f.send(request('search',{query:'Studio',project:'PRIVATE'}))).status,400)
  assert.equal((await f.send(request('remember',{...note(),notes:[]}))).status,400)
  const item=note()
  for(let i=0;i<2;i++)assert.deepEqual(await (await f.send(request('remember',item))).json(),
    {created:true,requestId:item.requestId})
  assert.equal((await f.send(request('remember',{...item,title:'Autre'}))).status,409)
  assert.equal((await (await f.send(request('search',{query:item.title}))).json()).results.length,1)
  f.revoke()
})

test('Clé simulée · aucun secret dans le transport, titres seuls, lecture du dernier cache uniquement',async t=>{
  const original=Request.prototype.json,posts=[]
  t.mock.method(Request.prototype,'json',async function(){
    const data=await original.call(this)
    posts.push({url:this.url,headers:[...this.headers],data})
    return data
  })
  const f=keySandbox()
  t.after(f.close)
  assert.deepEqual(Object.keys(f).sort(),['call','close'])
  await assert.rejects(f.call('oscar_search',{query:'Studio'}),refused)
  await assert.rejects(f.call('oscar_create',note()),refused)
  assert.deepEqual(await f.call('oscar_identity',{}),
    {accountId:'offline',accountLabel:'Oscar · Simulation',access:'demo'})
  await assert.rejects(f.call('oscar_read',{id:'absent'}),refused)
  const {results}=await f.call('oscar_search',{query:'Studio'})
  const {id}=results[0]
  assert.deepEqual(results,[{id,title:'Studio'}])
  results[0].title='Modifié'
  const item=await f.call('oscar_read',{id})
  assert.deepEqual(item,{id,title:'Studio',body:'Studio · 16:9 · 1920 × 1080',allowedProviders:[]})
  item.body='Modifié'
  assert.notEqual((await f.call('oscar_read',{id})).body,item.body)
  const data=note()
  await f.call('oscar_create',data)
  await f.call('oscar_search',{query:'Palette'})
  await assert.rejects(f.call('oscar_read',{id}),refused)
  const headers=[['content-type','application/json']]
  assert.deepEqual(posts,[{url:origin+'connect',headers,data:{}},{url:origin+'search',headers,data:{query:'Studio'}},
    {url:origin+'remember',headers,data},{url:origin+'search',headers,data:{query:'Palette'}}])
})

test('Clé simulée · isolation, opérations refusées et effacement à la fermeture',async t=>{
  const a=keySandbox(),b=keySandbox()
  t.after(a.close)
  t.after(b.close)
  await a.call('oscar_identity',{})
  await b.call('oscar_identity',{})
  for(const name of ['search','remember','delete','oscar_update','oscar_sync','tools/call']){
    await assert.rejects(a.call(name,{}),refused)
  }
  await assert.rejects(a.call('oscar_create',{...note(),other:'PRIVATE'}),refused)
  await assert.rejects(a.call('oscar_search',{query:'PRIVATE',key:{}}),refused)
  const data=note()
  await a.call('oscar_create',data)
  const search=f=>f.call('oscar_search',{query:data.title})
  const [{id}]=(await search(a)).results
  assert.deepEqual(await search(b),{results:[]})
  await assert.rejects(b.call('oscar_read',{id}),refused)
  assert.equal((await a.call('oscar_read',{id})).body,data.body)
  const pending=search(a)
  a.close()
  a.close()
  await assert.rejects(pending,refused)
  await assert.rejects(a.call('oscar_identity',{}),refused)
  await assert.rejects(a.call('oscar_read',{id}),refused)
  await assert.rejects(a.call('oscar_create',data),refused)
  assert.deepEqual(await search(b),{results:[]})
})

test('Clé simulée · attribution par le serveur, impossible de rebaptiser Muse en Oscar',async()=>{
  const f=keyTestServer(),muse=f.issue({integration:'Muse'})
  assert.equal((await connect(muse)).status,403)
  assert.equal((await muse.send(request('connect',{integration:'Oscar'}))).status,403)
  assert.equal((await muse.send(request('remember',{...note(),integration:'Oscar'}))).status,403)
  await assert.rejects(muse.sandbox().call('oscar_identity',{}),refused)
  assert.ok(f.audit().every(entry=>entry.integration==='Muse' && entry.status===403))
  assert.equal((await f.send(request('connect',{integration:'Oscar'}))).status,400)
  const identity=await (await connect(f)).json()
  assert.equal(identity.integration,'Oscar')
  assert.deepEqual(identity.rights,['search','remember'])
  assert.notEqual(f.audit()[0].connectionId,identity.connectionId)
  assert.equal((await f.send(request('search',{query:'Studio',accountId:'demo-2'}))).status,400)
  assert.equal((await f.send(request('remember',{...note(),integration:'Muse'}))).status,400)
})

test('Clé simulée · droits distincts par connexion et données séparées par compte',async()=>{
  const f=keyTestServer()
  const read=f.issue({rights:['search']}),write=f.issue({rights:['remember']}),other=f.issue({account:2})
  const [reader,writer,second]=await Promise.all([read,write,other].map(async c=>(await connect(c)).json()))
  assert.equal(reader.accountId,writer.accountId)
  assert.notEqual(reader.connectionId,writer.connectionId)
  assert.notEqual(second.accountId,reader.accountId)
  assert.deepEqual(reader.rights,['search'])
  assert.deepEqual(writer.rights,['remember'])
  const item=note()
  assert.equal((await read.send(request('remember',item))).status,403)
  assert.equal((await write.send(request())).status,403)
  assert.equal((await write.send(request('remember',item))).status,200)
  const search=async c=>(await (await c.send(request('search',{query:item.title}))).json()).results
  assert.equal((await search(read))[0].body,item.body)
  assert.deepEqual(await search(other),[])
  assert.equal((await other.send(request('remember',{...item,body:'Autre compte'}))).status,200)
  assert.equal((await search(read))[0].body,item.body)
  write.revoke()
  assert.equal((await search(read)).length,1)
  const audit=f.audit()
  assert.deepEqual(audit[5],{operation:'remember',status:200,integration:'Oscar',
    accountId:writer.accountId,connectionId:writer.connectionId})
  assert.equal(audit.at(-1).connectionId,reader.connectionId)
  assert.doesNotMatch(JSON.stringify(audit),/Palette|cuivre|Autre compte|requestId|query|body/)
  audit[5].integration='Muse'
  assert.equal(f.audit()[5].integration,'Oscar')
})

test('Clé simulée · expiration, révocation ou réattribution bloquent aussi les lectures en cache',async()=>{
  for(const action of ['expire','revoke','account','integration','rights']){
    let now=10
    const f=keyTestServer({clock:()=>now}),key=f.issue({ttlMs:100})
    const client=key.sandbox()
    await client.call('oscar_identity',{})
    const [{id}]=(await client.call('oscar_search',{query:'Studio'})).results
    await client.call('oscar_read',{id})
    assert.equal(f.audit().at(-1).operation,'cache')
    if(action==='expire')now+=100
    else if(action==='revoke')key.revoke()
    else key.change({[action]:{account:2,integration:'Muse',rights:['remember']}[action]})
    await assert.rejects(client.call('oscar_read',{id}),refused)
    assert.equal(f.audit().at(-1).status,['expire','revoke'].includes(action)?401:403)
    await assert.rejects(client.call('oscar_create',note()),refused)
    await assert.rejects(client.call('oscar_identity',{}),refused)
  }
})

test('Clé simulée · changement de droit en cours de requête et avant reconnexion',async()=>{
  const f=keyTestServer(),client=f.sandbox()
  await client.call('oscar_identity',{})
  const pending=client.call('oscar_create',note())
  f.change({rights:['search']})
  await assert.rejects(pending,refused)
  assert.equal(f.audit().at(-1).status,403)
  const other=f.issue(),second=other.sandbox()
  await second.call('oscar_identity',{})
  other.change({account:2})
  await assert.rejects(second.call('oscar_identity',{}),refused)
  assert.equal(f.audit().at(-1).operation,'connect')
  assert.equal(f.audit().at(-1).status,403)
})
