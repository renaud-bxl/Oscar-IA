import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import {EventEmitter} from 'node:events'
import {randomBytes,createHash} from 'node:crypto'
import {discoverAppOAuth} from '../second-brain-discovery.mjs'

// All endpoints, OAuth values, responses, browser and loopback are simulated.
const fresh=()=>randomBytes(32).toString('base64url')
const endpoint='https://memory.invalid/api/mcp', issuer='https://identity.invalid/tenant'
const prm='https://memory.invalid/.well-known/oauth-protected-resource'
const discovery='https://identity.invalid/.well-known/oauth-authorization-server/tenant'
const resource='https://memory.invalid/prm'
const refused=e=>e.message==='Second Brain : autorisation refusée, expirée ou incompatible.'

function fixture(t){
  const abort=new AbortController()
  const noNetwork=t.mock.method(globalThis,'fetch',()=>{throw Error('Réseau interdit')})
  const code=fresh(), bearer=fresh(), client=fresh()
  const f={
    urls:[],browsers:0,callbacks:0,closed:0,registrations:0,exchanges:0,calls:0,
    challenge:'Basic realm="test, test", Bearer resource_metadata="'+resource+'", scope="notes.read"',
    info:{resource:endpoint,authorization_servers:[issuer],scopes_supported:['notes.write','offline_access']},
    meta:{issuer,authorization_endpoint:issuer+'/authorize',token_endpoint:issuer+'/token',
      registration_endpoint:issuer+'/register',response_types_supported:['code'],
      token_endpoint_auth_methods_supported:['none'],code_challenge_methods_supported:['S256'],
      authorization_response_iss_parameter_supported:true},
    grant:{access_token:bearer,token_type:'Bearer',scope:'notes.read',expires_in:90},
    expected:'notes.read'
  }
  t.after(()=>assert.equal(noNetwork.mock.callCount(),0))
  const server=Object.assign(new EventEmitter(),{
    listen(opts,ready){
      assert.equal(opts.host,'127.0.0.1')
      assert.equal(opts.port,0)
      assert.equal(opts.exclusive,true)
      f.callbacks++
      ready()
    },
    address:()=>({port:53067}),close(){f.closed++},closeAllConnections(){}
  })
  t.mock.method(http,'createServer',(_,handler)=>server.on('request',handler))
  const redirect='http://127.0.0.1:53067/oauth/callback'
  let challenge
  function openBrowser(url){
    f.browsers++
    const target=new URL(url), params=target.searchParams
    assert.equal(target.origin+target.pathname,issuer+'/authorize')
    assert.ok(params.get('client_id')===client && !params.has('client_secret') && !params.has('code_verifier'))
    assert.equal(params.get('resource'),endpoint)
    assert.equal(params.get('redirect_uri'),redirect)
    assert.equal(params.get('scope'),f.expected)
    assert.equal(params.get('response_type'),'code')
    assert.equal(params.get('code_challenge_method'),'S256')
    challenge=params.get('code_challenge')
    const callback=new URL(redirect)
    callback.search=new URLSearchParams({code,state:params.get('state'),iss:issuer}).toString()
    f.editCallback?.(callback.searchParams)
    server.emit('request',{method:'GET',headers:{host:callback.host},url:callback.pathname+callback.search},{
      writeHead(status){f.status=status},
      end(text){assert.ok(!text.includes(code))}
    })
    if(f.status!==200)abort.abort()
  }
  async function fetchImpl(url,init){
    const {method,body}=init, headers=new Headers(init.headers)
    assert.equal(init.redirect,'error')
    assert.equal(init.credentials,'omit')
    assert.ok(!headers.has('cookie'))
    if(headers.has('authorization')){
      assert.ok(url===endpoint && headers.get('authorization')==='Bearer '+bearer)
      f.calls++
      return Response.json({},{status:f.unauthorized?401:200})
    }
    f.urls.push(url)
    const override=f.reply?.(url)
    if(override)return override
    if(method==='GET'){
      assert.equal(body,undefined)
      if(url===endpoint)return new Response(null,{status:401,headers:{'WWW-Authenticate':f.challenge}})
      if(url===resource || url===prm || url===prm+'/api/mcp')return Response.json(f.info)
      if(url===discovery || url===issuer+'/.well-known/openid-configuration')return Response.json(f.meta)
    }
    if(method==='POST' && url===issuer+'/register'){
      f.registrations++
      assert.equal(f.callbacks,1)
      assert.equal(headers.get('content-type'),'application/json')
      const request=JSON.parse(body)
      assert.deepEqual(request,{client_name:'Oscar IA',redirect_uris:[redirect],token_endpoint_auth_method:'none',
        grant_types:['authorization_code'],response_types:['code'],...(f.expected&&{scope:f.expected})})
      return Response.json({...request,client_id:client,...f.registration},{status:201})
    }
    if(method==='POST' && url===issuer+'/token'){
      f.exchanges++
      assert.equal(headers.get('content-type'),'application/x-www-form-urlencoded')
      assert.ok(body.get('client_id')===client && body.get('code')===code && !body.has('client_secret'))
      assert.equal(body.get('grant_type'),'authorization_code')
      assert.equal(body.get('resource'),endpoint)
      assert.equal(body.get('redirect_uri'),redirect)
      assert.ok(createHash('sha256').update(body.get('code_verifier')).digest('base64url')===challenge)
      return Response.json(f.grant)
    }
    throw Error('Appel non prévu')
  }
  f.discover=(url=endpoint)=>discoverAppOAuth(url,{fetchImpl,signal:abort.signal})
  f.run=async()=>f.authorize(await f.discover())
  f.authorize=(result,signal)=>result.authorize({openBrowser,signal})
  return f
}

test('Découverte · défi prioritaire, accord distinct avant inscription, PKCE et session limitée',async t=>{
  const f=fixture(t), before=Date.now(), result=await f.discover()
  assert.deepEqual(f.urls,[endpoint,resource,discovery])
  assert.equal(f.callbacks+f.registrations+f.browsers+f.exchanges,0)
  assert.equal(result.issuer,issuer)
  assert.equal(result.source,'challenge')
  assert.deepEqual(result.scopes,['notes.read'])
  result.scopes.push('notes.write')
  const auth=await f.authorize(result)
  t.after(()=>auth.close())
  assert.deepEqual(Object.keys(auth).sort(),['close','expiresAt','granted','request'])
  assert.deepEqual(auth.granted,['notes.read'])
  assert.ok(auth.expiresAt>=before+90_000 && auth.expiresAt<=Date.now()+90_000)
  assert.equal(f.closed,1)
  assert.equal(f.calls,0)
  await assert.rejects(f.authorize(result),refused)
  assert.equal(f.registrations,1)
  await assert.rejects(auth.request(issuer),refused)
  await auth.request(endpoint,{method:'POST',body:'{}'})
  f.unauthorized=true
  assert.equal((await auth.request(endpoint)).status,401)
  await assert.rejects(auth.request(endpoint),refused)
  assert.equal(f.calls,2)
  assert.equal(f.exchanges,1)
})

test('Découverte · replis RFC 9728 et RFC 8414, portée en ligne des métadonnées et écho absent',async t=>{
  const f=fixture(t)
  f.reply=url=>{
    if(url===endpoint)return new Response(null,{status:405})
    if([prm+'/api/mcp',discovery,'https://identity.invalid/.well-known/openid-configuration/tenant'].includes(url))
      return new Response(null,{status:404})
  }
  f.expected='notes.write'
  delete f.grant.scope
  const result=await f.discover()
  assert.deepEqual(f.urls,[endpoint,prm+'/api/mcp',prm,discovery,
    'https://identity.invalid/.well-known/openid-configuration/tenant',issuer+'/.well-known/openid-configuration'])
  assert.equal(result.source,'metadata')
  assert.deepEqual(result.scopes,['notes.write'])
  const auth=await f.authorize(result)
  assert.equal(auth.granted,null)
  auth.close()
})

test('Découverte · sans indication, aucune portée envoyée, aucun renouvellement',async t=>{
  const f=fixture(t)
  f.challenge='Bearer realm="fictif"'
  delete f.info.scopes_supported
  f.expected=null
  delete f.grant.scope
  f.grant.refresh_token=fresh()
  const result=await f.discover()
  assert.equal(result.source,'default')
  assert.deepEqual(result.scopes,[])
  const auth=await f.authorize(result)
  auth.close()
  assert.equal(auth.granted,null)
  assert.equal(f.exchanges,1)
  assert.equal(f.calls,0)
})

test('Découverte · aucune requête pour un hôte arbitraire ou un test sans transport injecté',async t=>{
  const f=fixture(t)
  await assert.rejects(discoverAppOAuth(endpoint),refused)
  await assert.rejects(discoverAppOAuth(endpoint,{fetchImpl:globalThis.fetch}),refused)
  for(const url of ['http://memory.invalid','https://memory.invalid:8080','https://example.org/api/mcp',
    'https://127.0.0.1','https://name@memory.invalid/',endpoint+'?key=x',endpoint+'#target']){
    await assert.rejects(f.discover(url),refused)
  }
  assert.deepEqual(f.urls,[])
})

test('Découverte · refus des métadonnées incompatibles ou ambiguës avant inscription',async t=>{
  const f=fixture(t)
  for(const [object,key,value] of [
    [f,'challenge','Bearer scope="notes.read", scope="notes.write"'],
    [f,'challenge','Bearer scope="offline_access"'],
    [f,'challenge','Bearer resource_metadata="https://example.org/private"'],
    [f,'challenge','Bearer scope="a", Bearer scope="b"'],
    [f.info,'resource',endpoint+'/other'],[f.info,'authorization_servers',['https://example.org']],
    [f.meta,'registration_endpoint',undefined],[f.meta,'issuer',issuer+'/other'],
    [f.meta,'token_endpoint','https://example.org/token'],[f.meta,'authorization_endpoint','http://auth.invalid'],
    [f.meta,'registration_endpoint',issuer+'/register?extra=true'],
    [f.meta,'code_challenge_methods_supported',['plain']],[f.meta,'token_endpoint_auth_methods_supported',['private_key_jwt']]
  ]){
    const previous=object[key]
    object[key]=value
    await assert.rejects(f.discover(),refused)
    object[key]=previous
  }
  assert.ok(f.urls.every(url=>new URL(url).hostname.endsWith('.invalid')))
  assert.equal(f.callbacks+f.registrations+f.browsers,0)
})

test('Découverte · redirection, panne et réponse trop grande sans divulgation',async t=>{
  const f=fixture(t)
  for(const reply of [
    ()=>Response.redirect('https://other.invalid'),
    url=>url===resource && Response.json('x'.repeat(65537)),
    url=>url===discovery && new Response('Diagnostic privé',{status:500}),
    ()=>{throw Error('Diagnostic privé')}
  ]){
    f.reply=reply
    await assert.rejects(f.discover(),refused)
  }
  assert.equal(f.callbacks,0)
})

test('Découverte · annulation avant accord, aucune inscription ni ouverture du navigateur',async t=>{
  const f=fixture(t), result=await f.discover()
  await assert.rejects(f.authorize(result,AbortSignal.abort()),refused)
  assert.equal(f.callbacks+f.registrations+f.browsers,0)
})

for(const key of ['client_secret','redirect_uris','token_endpoint_auth_method','scope','grant_types']){
  test('Inscription native · refus avant navigateur du champ incompatible '+key,async t=>{
    const f=fixture(t)
    f.registration={[key]:{client_secret:fresh(),redirect_uris:['http://localhost/cb'],
      token_endpoint_auth_method:'client_secret_basic',scope:'notes.read notes.write',
      grant_types:['authorization_code','refresh_token']}[key]}
    await assert.rejects(f.run(),refused)
    assert.equal(f.closed,1)
    assert.equal(f.browsers+f.exchanges,0)
  })
}

test('Retour local · refus de la personne avant échange',async t=>{
  const f=fixture(t)
  f.editCallback=params=>params.set('error','access_denied')
  await assert.rejects(f.run(),refused)
  assert.equal(f.status,400)
  assert.equal(f.exchanges,0)
  assert.equal(f.closed,1)
})

for(const scope of ['notes.read notes.write','notes.read offline_access','notes.read notes.read']){
  test('Retour OAuth · refus de la portée inattendue '+scope,async t=>{
    const f=fixture(t)
    f.grant.scope=scope
    await assert.rejects(f.run(),refused)
    assert.equal(f.exchanges,1)
    assert.equal(f.calls,0)
  })
}
