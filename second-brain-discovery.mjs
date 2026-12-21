// Native public client. No client secret, persistent credential or refresh.
import http from 'node:http'
import {createHash, randomBytes} from 'node:crypto'
import {publishedResource} from './second-brain-policy.mjs'

const fail = () => Error('Second Brain : autorisation refusée, expirée ou incompatible.')
const check = ok => { if (!ok) throw fail() }
const nonce = () => randomBytes(32).toString('base64url')
const loopback = '127.0.0.1'
const callback = '/oauth/callback'
const has = (list, value) => Array.isArray(list) && list.includes(value)
const safe = {redirect:'error', credentials:'omit', cache:'no-store', referrerPolicy:'no-referrer'}

function pinned(value, origin) {
  const u = new URL(value)
  check(u.protocol === 'https:' && !u.username && !u.password && !/[?#]/.test(value))
  check(u.href === value || u.origin === value)
  if (origin) check(u.origin === origin)
  return u
}

// Bound both time and decoded body size. Never include remote text in errors.
async function document(fetchImpl, urls, signal, body, registration=false) {
  for (const url of new Set(urls)) {
    signal.throwIfAborted()
    const r = await fetchImpl(url, {
      ...safe, method:body ? 'POST' : 'GET', body,
      signal:AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      headers:{Accept:'application/json', ...(body && {'Content-Type':registration?'application/json':'application/x-www-form-urlencoded'})}
    })
    try {
      check(!r.redirected && (!r.url || r.url === url))
      if (!body && r.status === 404) continue
      check((r.status === 200 || (registration && r.status===201)) &&
        /^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')))
      let size = 0
      const parts = []
      for await (const part of r.body) {
        size += part.length
        check(size <= 65_536)
        parts.push(part)
      }
      signal.throwIfAborted()
      const data = JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)))
      check(data && typeof data === 'object' && !Array.isArray(data) && !data.error)
      return data
    } finally {
      if(r.body && !r.body.locked)await r.body.cancel().catch(()=>{})
    }
  }
  throw fail()
}

async function codeFromBrowser(meta, params, openBrowser, signal, register) {
  signal.throwIfAborted()
  const {promise, resolve, reject} = Promise.withResolvers()
  const stop = () => reject(fail())
  let redirect, ready=false
  const server = http.createServer({maxHeaderSize:8192, headersTimeout:5000, requestTimeout:10_000}, (req,res) => {
    const reply = ok => {
      res.writeHead(ok ? 200 : 400, {
        'Content-Type':'text/plain; charset=utf-8', 'Cache-Control':'no-store',
        'Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'",
        'Referrer-Policy':'no-referrer', Connection:'close'
      })
      res.end(ok ? 'Retourne dans Oscar IA. Tu peux fermer cet onglet.' : 'Demande refusée.')
    }
    // Ignore unrelated local traffic, including browser favicon requests.
    if (!ready || req.method !== 'GET' || req.headers.host !== redirect.host ||
        !req.url.startsWith(callback + '?')) return reply(false)
    const q = new URLSearchParams(req.url.slice(callback.length+1))
    if (q.getAll('state').length !== 1 || q.get('state') !== params.state) return reply(false)
    const validIssuer = (q.has('iss') || meta.authorization_response_iss_parameter_supported === true)
      ? q.getAll('iss').length === 1 && q.get('iss') === meta.issuer : true
    if (!validIssuer || q.has('error') || q.getAll('code').length !== 1 || !q.get('code')) {
      reply(false)
      return stop()
    }
    reply(true)
    resolve({code:q.get('code'), redirect_uri:redirect.href})
  })
  server.once('error', stop)
  signal.addEventListener('abort', stop, {once:true})
  try {
    server.listen({host:loopback, port:0, exclusive:true, signal}, () => {
      if (signal.aborted) return
      redirect = new URL('http://' + loopback + ':' + server.address().port + callback)
      Promise.resolve().then(async()=>{
        if(register)params.client_id=await register(redirect.href)
        signal.throwIfAborted()
        const target = new URL(meta.authorization_endpoint)
        target.search = new URLSearchParams({...params, redirect_uri:redirect.href}).toString()
        ready=true
        return openBrowser(target.href)
      }).catch(stop)
    })
    return await promise
  } finally {
    signal.removeEventListener('abort', stop)
    server.close()
    server.closeAllConnections()
  }
}

function session(endpoint, data, scopes, fetchImpl) {
  check(data.token_type?.toLowerCase() === 'bearer' && typeof data.access_token === 'string' &&
    /^[a-zA-Z0-9._~+\/-]+=*$/.test(data.access_token))
  // An omitted echo is reported as unknown, never as evidence of limited rights.
  const actual = data.scope===undefined?null:parseScopes(data.scope)
  check(!actual || actual.every(s=>scopes.includes(s)))
  check(Number.isSafeInteger(data.expires_in) && data.expires_in > 0)
  const duration = Math.min(data.expires_in, 3600) * 1000
  const expires = Date.now() + duration
  const cancelled = new AbortController()
  let bearer = data.access_token
  const close = () => { clearTimeout(timer); bearer = undefined; cancelled.abort() }
  const timer = setTimeout(close, duration).unref()
  async function request(url, options = {}) {
    try {
      if (Date.now() >= expires) close()
      const {method='GET', body, signal} = options
      check(bearer && url === endpoint && ['POST','GET','DELETE'].includes(method))
      const headers = new Headers(options.headers)
      check(!headers.has('host') && !headers.has('authorization') && !headers.has('cookie'))
      headers.set('Authorization','Bearer ' + bearer)
      const r = await fetchImpl(endpoint, {
        ...safe, method, body, headers,
        signal:AbortSignal.any([cancelled.signal, AbortSignal.timeout(30_000), ...(signal ? [signal] : [])])
      })
      check(!r.redirected && (!r.url || r.url === endpoint) && Math.floor(r.status/100) !== 3)
      if (r.status === 401 || r.status === 403) close()
      return r
    } catch { throw fail() }
  }
  return {request,close,granted:actual,expiresAt:expires}
}

// MCP 2025-11-25 authorization, RFC 9728 / 8414 / 7591. Only the exact
// candidate or a .invalid test host is allowed, always via an injected transport.
function appOrigin(endpoint,fetchImpl){
  const resource=pinned(endpoint), mock=resource.hostname.endsWith('.invalid')
  check((endpoint===publishedResource || mock) && typeof fetchImpl==='function' && fetchImpl!==globalThis.fetch)
  const origins=new Set([resource.origin,'https://app.base44.com','https://auth.base44.com'])
  function approved(value){
    check(typeof value==='string' && value.length<=2048 && !/[\s\\]/.test(value))
    const url=pinned(value)
    check(!url.port && (mock?url.hostname.endsWith('.invalid'):origins.has(url.origin)))
    return url
  }
  approved(endpoint)
  return {resource,approved}
}

function parseScopes(value){
  const fields=typeof value==='string'?value.split(' '):value
  check(Array.isArray(fields) && fields.length>0 && fields.length<=64 &&
    new Set(fields).size===fields.length && fields.every(s=>typeof s==='string' &&
      /^[a-zA-Z0-9:._/-]{1,128}$/.test(s) && s.toLowerCase()!=='offline_access'))
  return [...fields]
}

// Commas and escaped quotes inside a quoted realm are not new challenges.
function bearerChallenge(header){
  if(!header)return {}
  check(header.length<=8192)
  let quoted=false, start=0, active=false, found=false
  const params=Object.create(null)
  for(let i=0;i<=header.length;i++){
    const ch=header[i]
    if(quoted && ch==='\\'){i++;continue}
    if(ch==='"')quoted=!quoted
    if(quoted || (i<header.length && ch!==','))continue
    let part=header.slice(start,i).trim()
    start=i+1
    if(!/^[\w.-]+\s*=/.test(part)){
      active=/^Bearer(?:\s|$)/i.test(part)
      if(!active)continue
      check(!found)
      found=true
      part=part.slice(6).trim()
      if(!part)continue
    }
    if(!active)continue
    const pair=/^([\w.-]+)\s*=\s*(?:"((?:[^"\\]|\\.)*)"|([^\s",]+))$/.exec(part)
    check(pair)
    const name=pair[1].toLowerCase()
    check(!Object.hasOwn(params,name))
    params[name]=pair[2]===undefined?pair[3]:pair[2].replace(/\\(.)/g,'$1')
  }
  check(!quoted)
  return params
}

async function challengeAt(endpoint,fetchImpl,signal){
  signal.throwIfAborted()
  const response=await fetchImpl(endpoint,{...safe,method:'GET',headers:{Accept:'text/event-stream'},
    signal:AbortSignal.any([signal,AbortSignal.timeout(10_000)])})
  try{
    check(!response.redirected && (!response.url || response.url===endpoint) &&
      [200,401,404,405,406].includes(response.status))
    return response.status===401?bearerChallenge(response.headers.get('www-authenticate')):{}
  }finally{
    // Never consume an event or data returned by an unprotected endpoint.
    await response.body?.cancel().catch(()=>{})
  }
}

async function registerNative(meta,redirect,scopes,fetchImpl,signal){
  const body={client_name:'Oscar IA',redirect_uris:[redirect],token_endpoint_auth_method:'none',
    grant_types:['authorization_code'],response_types:['code']}
  if(scopes.length)body.scope=scopes.join(' ')
  const registration=await document(fetchImpl,[meta.registration_endpoint],signal,JSON.stringify(body),true)
  check(typeof registration.client_id==='string' && /^[\x21-\x7e]{1,256}$/.test(registration.client_id) &&
    !Object.hasOwn(registration,'client_secret') && registration.token_endpoint_auth_method==='none' &&
    Array.isArray(registration.redirect_uris) && registration.redirect_uris.length===1 &&
    registration.redirect_uris[0]===redirect)
  for(const key of ['grant_types','response_types']){
    const list=registration[key]
    if(list!==undefined)check(Array.isArray(list) && list.length===1 && list[0]===body[key][0])
  }
  if(registration.scope!==undefined)check(typeof registration.scope==='string' &&
    parseScopes(registration.scope).every(scope=>scopes.includes(scope)))
  return registration.client_id
}

export async function discoverAppOAuth(endpoint,{fetchImpl,signal}={}){
  try{
    const {resource,approved}=appOrigin(endpoint,fetchImpl)
    const transport=fetchImpl
    const timeout=AbortSignal.any([AbortSignal.timeout(30_000),...(signal?[signal]:[])])
    const challenge=await challengeAt(endpoint,transport,timeout)
    const base=resource.origin+'/.well-known/oauth-protected-resource'
    const urls=challenge.resource_metadata===undefined?[base+resource.pathname,base]:
      [approved(challenge.resource_metadata).href]
    const info=await document(transport,urls,timeout)
    check(info.resource===endpoint && Array.isArray(info.authorization_servers) && info.authorization_servers.length)
    if(info.bearer_methods_supported!==undefined)check(has(info.bearer_methods_supported,'header'))
    const issuer=info.authorization_servers[0], auth=approved(issuer)
    let source='default', scopes=[]
    if(challenge.scope!==undefined){
      source='challenge'
      scopes=parseScopes(challenge.scope)
    }else if(info.scopes_supported!==undefined){
      check(Array.isArray(info.scopes_supported))
      const online=info.scopes_supported.filter(s=>s!=='offline_access')
      if(online.length){source='metadata';scopes=parseScopes(online)}
    }
    const path=auth.pathname.replace(/\/$/,'')
    const meta=await document(transport,[
      auth.origin+'/.well-known/oauth-authorization-server'+path,
      auth.origin+'/.well-known/openid-configuration'+path,
      auth.origin+path+'/.well-known/openid-configuration'
    ],timeout)
    check(meta.issuer===issuer && has(meta.response_types_supported,'code') &&
      has(meta.code_challenge_methods_supported,'S256'))
    if(meta.grant_types_supported!==undefined)check(has(meta.grant_types_supported,'authorization_code'))
    if(meta.token_endpoint_auth_methods_supported!==undefined)check(has(meta.token_endpoint_auth_methods_supported,'none'))
    for(const key of ['registration_endpoint','authorization_endpoint','token_endpoint'])approved(meta[key])

    // The host shows this discovery result for explicit approval. Registration
    // is deferred until authorize(), using the callback actually bound by Node.
    let unused=true
    async function authorize({openBrowser,signal:consentSignal}={}){
      try{
        check(unused && typeof openBrowser==='function')
        unused=false
        const lifetime=AbortSignal.any([AbortSignal.timeout(180_000),...[signal,consentSignal].filter(Boolean)])
        const verifier=nonce()
        const params={resource:endpoint,response_type:'code',state:nonce(),
          code_challenge_method:'S256',code_challenge:createHash('sha256').update(verifier).digest('base64url')}
        if(scopes.length)params.scope=scopes.join(' ')
        const response=await codeFromBrowser(meta,params,openBrowser,lifetime,
          redirect=>registerNative(meta,redirect,scopes,transport,lifetime))
        const data=await document(transport,[meta.token_endpoint],lifetime,new URLSearchParams({
          client_id:params.client_id,resource:endpoint,...response,grant_type:'authorization_code',code_verifier:verifier
        }))
        check(data.scope===undefined || typeof data.scope==='string')
        delete data.refresh_token
        return session(endpoint,data,scopes,transport)
      }catch{throw fail()}
    }
    return {issuer,scopes:[...scopes],source,authorize}
  }catch{throw fail()}
}
