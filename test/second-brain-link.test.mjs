import test from 'node:test'
import assert from 'node:assert/strict'
import {appLink,linkActions} from '../second-brain-link.mjs'
import {publishedResource} from '../second-brain-policy.mjs'

// The published address is compared as a string only. Discovery, consent,
// browser and MCP replies are in memory. No account, key or token is needed.
const issuer='https://authority.invalid'
const allowed=['initialize','notifications/initialized','tools/list']
const safe=e=>!e.message.includes('PRIVATE') && !e.message.includes('https://')
const confirmed={confirmed:true}
const consent=({ref})=>({ref,confirmed:true})

function fixture(t,enabled=true){
  const network=t.mock.method(globalThis,'fetch',()=>{throw Error('Réseau interdit')})
  const f={now:1000,discovered:0,registered:0,browsers:0,closed:0,methods:[],duration:60_000}
  const openBrowser=async url=>{
    assert.equal(url,issuer+'/approve')
    f.browsers++
  }
  async function discover(endpoint,{signal}){
    assert.equal(endpoint,publishedResource)
    f.discovered++
    f.signal=signal
    if(f.delayDiscovery)await f.delayDiscovery.promise
    if(f.fail==='discovery')throw Error('PRIVATE')
    return {issuer,scopes:['mcp'],source:'challenge',diagnostic:'PRIVATE',
      async authorize(options){
        assert.equal(options.openBrowser,openBrowser)
        assert.equal(options.signal,signal)
        f.registered++
        await options.openBrowser(issuer+'/approve')
        if(f.delayAuthorization)await f.delayAuthorization.promise
        if(f.fail==='authorization')throw Error('PRIVATE')
        let closed=false
        return {
          expiresAt:f.now+f.duration,granted:null,diagnostic:'PRIVATE',
          close(){if(!closed)f.closed++;closed=true},
          async request(destination,init){
            assert.equal(closed,false)
            assert.equal(destination,publishedResource)
            assert.equal(init.method,'POST')
            assert.equal(new Headers(init.headers).has('authorization'),false)
            const {id,method,params}=JSON.parse(init.body)
            f.methods.push(method)
            const reply=result=>Response.json({jsonrpc:'2.0',id,result})
            if(method==='initialize')return reply({
              protocolVersion:'2025-11-25',serverInfo:{name:'PRIVATE',version:'1'},capabilities:{tools:{}}
            })
            if(method==='notifications/initialized')return new Response(null,{status:202})
            assert.equal(method,'tools/list')
            assert.deepEqual(params,{})
            if(f.fail==='inventory')throw Error('PRIVATE')
            if(f.delayInventory){
              f.started.resolve()
              await f.delayInventory.promise
            }
            return reply({tools:[{name:'remember',description:'PRIVATE',
              inputSchema:{type:'object',properties:{title:{type:'string',default:'PRIVATE'}},required:['title']}}]})
          }
        }
      }}
  }
  const broker=appLink({enabled,discover,openBrowser,clock:()=>f.now})
  t.after(()=>{
    broker.close()
    assert.equal(network.mock.callCount(),0)
    assert.ok(f.methods.every(method=>allowed.includes(method)))
  })
  const call=broker.handle
  return Object.assign(f,{call,discover:()=>call('oauthDiscover',confirmed),
    authorize:d=>call('oauthAuthorize',consent(d)),status:()=>call('oauthStatus')})
}

test('Lien · option désactivée, aucune découverte implicite, surface RPC limitée',async t=>{
  const f=fixture(t,false)
  assert.deepEqual(await f.status(),{enabled:false,endpoint:publishedResource,active:null})
  assert.deepEqual([...linkActions].sort(),['oauthAuthorize','oauthCancel','oauthDisconnect','oauthDiscover','oauthStatus'])
  await assert.rejects(f.discover(),safe)
  await assert.rejects(f.authorize({ref:'inconnu'}),safe)
  assert.equal(f.discovered+f.registered+f.browsers,0)
})

test('Lien · deux accords distincts, une inscription, inventaire public seul et déconnexion locale',async t=>{
  const f=fixture(t)
  assert.deepEqual(await f.status(),{enabled:true,endpoint:publishedResource,active:null})
  assert.equal(f.discovered,0)
  const preview=await f.discover()
  assert.ok(preview.ref)
  assert.deepEqual(preview,{issuer,scopes:['mcp'],source:'challenge',endpoint:publishedResource,ref:preview.ref})
  assert.equal(f.registered+f.browsers+f.methods.length,0)
  await assert.rejects(f.discover(),safe)
  await assert.rejects(f.call('oauthAuthorize',{ref:preview.ref}),safe)
  await assert.rejects(f.authorize({ref:'inconnu'}),safe)
  assert.equal(f.registered,0)
  preview.scopes.push('other')
  const pending=f.authorize(preview)
  await assert.rejects(f.authorize(preview),safe)
  const view=await pending
  assert.deepEqual(view.active,{issuer,scopes:['mcp'],granted:null,expiresAt:61000,version:'2025-11-25',
    tools:[{name:'remember',inputs:['title'],required:['title'],outputs:[]}]})
  assert.equal(f.registered,1)
  assert.equal(f.browsers,1)
  assert.deepEqual(f.methods,allowed)
  view.active.tools[0].inputs.push('PRIVATE')
  assert.ok(!JSON.stringify(await f.status()).includes('PRIVATE'))
  await assert.rejects(f.discover(),safe)
  await assert.rejects(f.call('oauthDisconnect',{}),safe)
  assert.equal(f.closed,0)
  assert.equal((await f.call('oauthDisconnect',confirmed)).active,null)
  assert.equal(f.closed,1)
  await assert.rejects(f.authorize(preview),safe)
  assert.deepEqual(f.methods,allowed)
})

test('Lien · refuse tout paramétrage, accès au projet ou appel d’outil depuis l’interface',async t=>{
  const f=fixture(t)
  for(const payload of [{},{confirmed:'true'},{confirmed:false},{confirmed:true,endpoint:issuer},
    {...confirmed,scopes:['other']},{...confirmed,project:'PRIVATE'},{...confirmed,key:'PRIVATE'}]){
    await assert.rejects(f.call('oauthDiscover',payload),safe)
  }
  assert.equal(f.discovered,0)
  const draft=consent(await f.discover())
  for(const field of ['key','token','clientId','issuer','url','scope','code','memory','tool','payload']){
    await assert.rejects(f.call('oauthAuthorize',{...draft,[field]:'PRIVATE'}),safe)
  }
  for(const action of ['oauthCall','tools/call','sbSearch','oauthRead','oauthAuthorizeAndSync']){
    await assert.rejects(f.call(action,draft),safe)
  }
  assert.equal(f.registered+f.browsers+f.methods.length,0)
})

test('Lien · annulation pendant la découverte, une réponse tardive ne remplace pas un nouvel accord',async t=>{
  const f=fixture(t), hold=Promise.withResolvers()
  f.delayDiscovery=hold
  const pending=f.discover(), signal=f.signal
  await f.call('oauthCancel')
  assert.ok(signal.aborted)
  f.delayDiscovery=null
  const next=await f.discover()
  hold.resolve()
  await assert.rejects(pending,safe)
  assert.equal(f.registered,0)
  await f.authorize(next)
  assert.equal(f.registered,1)
})

test('Lien · refus après annulation ou expiration de l’accord de cinq minutes',async t=>{
  const f=fixture(t), cancelled=await f.discover()
  await f.call('oauthCancel')
  await assert.rejects(f.authorize(cancelled),safe)
  const expired=await f.discover()
  f.now+=300000
  await assert.rejects(f.authorize(expired),safe)
  assert.equal((await f.status()).active,null)
  assert.ok(f.signal.aborted)
  assert.notEqual((await f.discover()).ref,expired.ref)
  assert.equal(f.registered+f.browsers+f.methods.length,0)
})

test('Lien · les autorisations tardives sont fermées sans démarrer MCP',async t=>{
  const f=fixture(t)
  f.delayAuthorization=Promise.withResolvers()
  const pending=f.authorize(await f.discover())
  await f.call('oauthCancel')
  f.delayAuthorization.resolve()
  await assert.rejects(pending,safe)
  assert.equal(f.closed,1)
  assert.equal((await f.status()).active,null)
  assert.deepEqual(f.methods,[])
})

test('Lien · annulation pendant l’inventaire, aucune session tardive ni relance',async t=>{
  const f=fixture(t)
  f.delayInventory=Promise.withResolvers()
  f.started=Promise.withResolvers()
  const pending=f.authorize(await f.discover())
  await f.started.promise
  await f.call('oauthDisconnect',confirmed)
  f.delayInventory.resolve()
  await assert.rejects(pending,safe)
  assert.equal(f.closed,1)
  assert.equal((await f.status()).active,null)
  assert.deepEqual(f.methods,allowed)
})

test('Lien · expiration locale sans renouvellement ni nouvel inventaire',async t=>{
  const f=fixture(t)
  await f.authorize(await f.discover())
  f.now+=f.duration
  assert.equal((await f.status()).active,null)
  assert.equal(f.closed,1)
  assert.equal(f.registered,1)
  assert.deepEqual(f.methods,allowed)
})

for(const step of ['discovery','authorization','inventory']){
  test('Lien · diagnostic privé supprimé et reprise manuelle uniquement, '+step,async t=>{
    const f=fixture(t)
    f.fail=step
    if(step==='discovery')await assert.rejects(f.discover(),safe)
    else {
      const preview=await f.discover()
      await assert.rejects(f.authorize(preview),safe)
      await assert.rejects(f.authorize(preview),safe)
    }
    assert.equal((await f.status()).active,null)
    assert.equal(f.registered,step==='discovery'?0:1)
    assert.equal(f.closed,step==='inventory'?1:0)
    assert.equal(f.discovered,1)
  })
}
