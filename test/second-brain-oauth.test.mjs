import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {EventEmitter} from 'node:events'
import {createHash, randomBytes} from 'node:crypto'
import {authorizeBrain} from '../second-brain-oauth.mjs'

// Neither the browser nor a socket is opened. All opaque values are transient.
const fresh = () => randomBytes(32).toString('base64url')
const endpoint = 'https://memory.invalid/api/mcp'
const issuer = 'https://accounts.invalid/tenant'
const scopes = ['memory.read','memory.append']
const refused = e => e.message === 'Second Brain : autorisation refusée, expirée ou incompatible.'

function fixture(t, requested=scopes) {
  const abort = new AbortController()
  const code = fresh(), bearer = fresh()
  const f = {
    policy:{endpoint,issuer,scopes:requested,clientId:fresh()},
    resource:{resource:endpoint, authorization_servers:[issuer], scopes_supported:requested},
    meta:{
      issuer, authorization_endpoint:issuer + '/authorize', token_endpoint:issuer + '/token',
      response_types_supported:['code'], code_challenge_methods_supported:['S256'],
      token_endpoint_auth_methods_supported:['none'], authorization_response_iss_parameter_supported:true
    },
    grants:{token_type:'Bearer',scope:requested.join(' '),expires_in:300,access_token:bearer},
    closed:0,opened:0,exchanged:0,requests:0
  }
  const server = Object.assign(new EventEmitter(), {
    address:()=>({port:58004}),
    listen(opts, cb) {
      assert.equal(opts.host,'127.0.0.1')
      assert.equal(opts.port,0)
      assert.equal(opts.exclusive,true)
      cb()
    },
    close(){f.closed++}, closeAllConnections(){}
  })
  t.mock.method(http,'createServer',(_opts,handler)=>server.on('request', handler))
  let auth
  function openBrowser(url) {
    f.opened++
    const target = new URL(url)
    auth = target.searchParams
    assert.ok(target.origin + target.pathname === f.meta.authorization_endpoint)
    assert.ok(auth.get('resource') === endpoint && auth.get('scope') === requested.join(' '))
    assert.ok(auth.get('code_challenge_method') === 'S256' && !auth.has('code_verifier'))
    assert.ok(auth.get('state').length >= 40 && auth.get('client_id') === f.policy.clientId)
    const callback = new URL(auth.get('redirect_uri'))
    assert.ok(callback.href === 'http://127.0.0.1:58004/oauth/callback')
    callback.search = new URLSearchParams({state:auth.get('state'), code, iss:issuer}).toString()
    f.modify?.(callback)
    const req = {method:'GET', url:callback.pathname + callback.search, headers:{host:callback.host}}
    server.emit('request', req, {
      writeHead(status, headers) { f.status=status; assert.equal(headers['Cache-Control'],'no-store') },
      end(body) { assert.ok(!body.includes(code) && !body.includes(auth.get('state'))) }
    })
    if (f.status !== 200) abort.abort()
  }
  async function fetchImpl(url, opts) {
    assert.equal(opts.redirect,'error')
    assert.equal(opts.credentials,'omit')
    if (url === endpoint) {
      f.requests++
      assert.ok(opts.headers.get('authorization') === 'Bearer ' + bearer)
      if (f.reply) return f.reply(JSON.parse(opts.body))
      if (f.redirect) return Response.redirect('https://elsewhere.invalid')
      if (f.error) throw Error(bearer)
      return Response.json({}, {status:f.denied ? 401 : 200})
    }
    assert.ok(!new Headers(opts.headers).has('authorization'))
    if (url === 'https://memory.invalid/.well-known/oauth-protected-resource/api/mcp') {
      return f.fallback ? new Response(null,{status:404}) : Response.json(f.resource)
    }
    if (f.fallback && url === 'https://memory.invalid/.well-known/oauth-protected-resource') return Response.json(f.resource)
    if (url === 'https://accounts.invalid/.well-known/oauth-authorization-server/tenant') return Response.json(f.meta)
    if (url === issuer + '/token') {
      f.exchanged++
      const body = opts.body
      assert.ok(body.get('resource') === endpoint && body.get('code') === code && !body.has('client_secret'))
      assert.ok(body.get('redirect_uri') === auth.get('redirect_uri') && body.get('grant_type') === 'authorization_code')
      assert.ok(createHash('sha256').update(body.get('code_verifier')).digest('base64url') === auth.get('code_challenge'))
      return Response.json(f.grants)
    }
    throw Error('Requête imprévue')
  }
  f.start = () => authorizeBrain(f.policy,{openBrowser,fetchImpl,signal:abort.signal})
  return f
}

test('OAuth public, PKCE, ressource exacte et fermeture de la session',async t=>{
  const f = fixture(t)
  f.fallback = true
  const session = await f.start()
  assert.equal(f.closed,1)
  assert.deepEqual(Object.keys(session),['request','close'])
  assert.equal((await session.request(endpoint, {method:'POST',body:'{}'})).status,200)
  await assert.rejects(session.request(endpoint+'/other'),refused)
  await assert.rejects(session.request(endpoint,{headers:{Host:'elsewhere.invalid'}}),refused)
  session.close()
  await assert.rejects(session.request(endpoint),refused)
  assert.equal(f.requests,1)
})

test('Métadonnées, client et périmètre contrôlés avant le navigateur',async t=>{
  const f = fixture(t)
  for (const [object,key,value] of [
    [f.policy,'scopes',[]], [f.policy,'scopes',['*']], [f.resource,'resource','https://memory.invalid'],
    [f.resource,'authorization_servers',[]], [f.resource,'scopes_supported',['memory.read']],
    [f.meta,'issuer',issuer+'/'], [f.meta,'authorization_endpoint','https://elsewhere.invalid'],
    [f.meta,'token_endpoint','http://accounts.invalid/token'], [f.meta,'code_challenge_methods_supported',['plain']],
    [f.meta,'token_endpoint_auth_methods_supported',['client_secret_basic']]
  ]) {
    const previous = object[key]
    object[key] = value
    await assert.rejects(f.start(),refused)
    object[key] = previous
  }
  assert.equal(f.opened,0)
  assert.equal(f.exchanged,0)
})

for (const [name,modify] of [
  ['état incorrect',u=>u.searchParams.set('state',fresh())],
  ['émetteur absent',u=>u.searchParams.delete('iss')],
  ['émetteur modifié',u=>u.searchParams.set('iss',issuer+'/')],
  ['code en double',u=>u.searchParams.append('code',fresh())],
  ['hôte incorrect',u=>{u.hostname='localhost'}],
  ['refus',u=>u.searchParams.set('error','access_denied')]
]) test('Retour OAuth bloqué avant échange, '+name,async t=>{
  const f = fixture(t)
  f.modify = modify
  await assert.rejects(f.start(),refused)
  assert.equal(f.status,400)
  assert.equal(f.exchanged,0)
  assert.equal(f.closed,1)
})

for (const [label,scope] of [['absents',undefined],['insuffisants','memory.read'],['excessifs',scopes.join(' ')+' memory.delete']]) {
  test('Droits '+label+' refusés',async t=>{
    const f = fixture(t)
    f.grants.scope = scope
    await assert.rejects(f.start(),refused)
    assert.equal(f.exchanged,1)
    assert.equal(f.requests,0)
  })
}

test('Une session expirée ne peut plus appeler la ressource',async t=>{
  const f = fixture(t)
  const session = await f.start()
  const later = Date.now() + 301_000
  t.mock.method(Date,'now',()=>later)
  await assert.rejects(session.request(endpoint),refused)
  assert.equal(f.requests,0)
})

test('Aucun suivi de redirection ou de fuite lors d’une erreur réseau, révocation locale sur refus',async t=>{
  const f = fixture(t)
  const session = await f.start()
  f.redirect = true
  await assert.rejects(session.request(endpoint),refused)
  f.redirect = false
  f.error = true
  await assert.rejects(session.request(endpoint),refused)
  f.error = false
  f.denied = true
  await session.request(endpoint)
  await assert.rejects(session.request(endpoint),refused)
  assert.equal(f.requests,3)
})

test('Chaîne complète hors ligne · autorisation native, outils MCP vérifiés et copie confirmée',async t=>{
  const {connectBrainMcp}=await import('../second-brain-mcp.mjs')
  const {profileFor}=await import('../second-brain-policy.mjs')
  const {secondBrain}=await import('../second-brain.mjs')
  const f=fixture(t,['oscar:create'])
  const profile=profileFor('write',{write:{...f.policy,protocolVersion:'2025-11-25',audienceEnforced:true,
    accountIsolation:true,isolatedGrant:true,createOnly:true,idempotent:true}})
  assert.ok(profile)
  const writes=[]
  f.reply=({id,method,params})=>{
    const ok=result=>Response.json({jsonrpc:'2.0',id,result})
    if(method==='initialize')return ok({protocolVersion:profile.protocolVersion,serverInfo:{name:'fake',version:'1'},capabilities:{tools:{}}})
    if(method==='notifications/initialized')return new Response(null,{status:202})
    if(method==='tools/list')return ok({tools:profile.tools})
    assert.equal(method,'tools/call')
    if(params.name==='oscar_identity')return ok({structuredContent:{accountId:'test',accountLabel:'Fictif',access:'write'}})
    assert.equal(params.name,'oscar_create')
    writes.push(params.arguments)
    return ok({structuredContent:{created:true,requestId:params.arguments.requestId}})
  }
  const connector={available:mode=>mode==='write',open:async()=>connectBrainMcp(profile,await f.start())}
  const brain=secondBrain({connector})
  t.after(()=>brain.disconnect())
  const p={id:'a',notes:[{id:'one',title:'Studio',body:'Essai',shared:true}]}
  const action=(a,d)=>brain.handle(a,d,p,()=>p)
  const status=await action('sbConnect',{mode:'write'})
  assert.equal(status.account,'Fictif')
  const draft=await action('sbPrepareWrite',{noteId:'one'})
  assert.equal(writes.length,0)
  assert.equal(await action('sbCommitWrite',{confirmed:true,ref:draft.ref}),true)
  assert.equal(writes.length,1)
  assert.deepEqual(Object.keys(writes[0]).sort(),['body','requestId','title'])
  assert.equal(writes[0].body,'Essai')
  assert.equal(f.exchanged,1)
})
