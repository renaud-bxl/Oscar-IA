// Native public client. Only the reviewed, backend-owned policy may supply
// these URLs, client identifier and scopes. There is no client secret or cache.
import http from 'node:http'
import {createHash, randomBytes} from 'node:crypto'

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
async function document(fetchImpl, urls, signal, body) {
  for (const url of new Set(urls)) {
    const r = await fetchImpl(url, {
      ...safe, method:body ? 'POST' : 'GET', body,
      signal:AbortSignal.any([signal, AbortSignal.timeout(10_000)]),
      headers:{Accept:'application/json', ...(body && {'Content-Type':'application/x-www-form-urlencoded'})}
    })
    check(!r.redirected && (!r.url || r.url === url))
    if (!body && r.status === 404) {
      await r.body?.cancel()
      continue
    }
    check(r.status === 200 && /^application\/json(?:\s*;|$)/i.test(r.headers.get('content-type')))
    let size = 0
    const parts = []
    for await (const part of r.body) {
      size += part.length
      check(size <= 65_536)
      parts.push(part)
    }
    const data = JSON.parse(Buffer.concat(parts).toString('utf8'))
    check(data && typeof data === 'object' && !Array.isArray(data) && !data.error)
    return data
  }
  throw fail()
}

async function codeFromBrowser(meta, params, openBrowser, signal) {
  signal.throwIfAborted()
  const {promise, resolve, reject} = Promise.withResolvers()
  const stop = () => reject(fail())
  let redirect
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
    if (!redirect || req.method !== 'GET' || req.headers.host !== redirect.host ||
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
      const target = new URL(meta.authorization_endpoint)
      target.search = new URLSearchParams({...params, redirect_uri:redirect.href}).toString()
      Promise.resolve().then(() => openBrowser(target.href)).catch(stop)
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
  // A missing scope echo is allowed in general OAuth, but does not prove that
  // this narrowly reviewed profile was granted. Do not silently broaden it.
  const actual = data.scope?.split(' ')
  check(actual?.length === scopes.length && scopes.every(s => actual.includes(s)))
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
  return {request, close}
}

export async function authorizeBrain(policy, {openBrowser, fetchImpl=globalThis.fetch, signal}={}) {
  try {
    const {endpoint, issuer, clientId} = policy
    check(typeof openBrowser === 'function' && typeof clientId === 'string' && clientId.length > 0)
    check(Array.isArray(policy.scopes) && policy.scopes.length)
    const scopes = [...policy.scopes]
    check(new Set(scopes).size === scopes.length && scopes.every(s => typeof s === 'string' &&
      /^[a-zA-Z0-9:._/-]+$/.test(s) && s !== 'offline_access'))
    const lifetime = AbortSignal.any([AbortSignal.timeout(180_000), ...(signal ? [signal] : [])])
    lifetime.throwIfAborted()
    const resource = pinned(endpoint), auth = pinned(issuer)
    const root = resource.origin + '/.well-known/oauth-protected-resource'
    const info = await document(fetchImpl, [root + (resource.pathname === '/' ? '' : resource.pathname), root], lifetime)
    check(info.resource === endpoint && has(info.authorization_servers, issuer))
    if (info.bearer_methods_supported) check(has(info.bearer_methods_supported, 'header'))
    if (info.scopes_supported) check(scopes.every(s => has(info.scopes_supported, s)))
    const path = auth.pathname.replace(/\/$/, '')
    const meta = await document(fetchImpl, [
      auth.origin + '/.well-known/oauth-authorization-server' + path,
      auth.origin + '/.well-known/openid-configuration' + path,
      auth.origin + path + '/.well-known/openid-configuration'
    ], lifetime)
    check(meta.issuer === issuer && has(meta.response_types_supported,'code') &&
      has(meta.code_challenge_methods_supported,'S256') && has(meta.token_endpoint_auth_methods_supported,'none'))
    if (meta.grant_types_supported) check(has(meta.grant_types_supported,'authorization_code'))
    if (meta.scopes_supported) check(scopes.every(s => has(meta.scopes_supported, s)))
    pinned(meta.authorization_endpoint, auth.origin)
    pinned(meta.token_endpoint, auth.origin)
    const verifier = nonce()
    const common = {client_id:clientId, resource:endpoint}
    const response = await codeFromBrowser(meta, {
      ...common, state:nonce(), response_type:'code', scope:scopes.join(' '),
      code_challenge_method:'S256', code_challenge:createHash('sha256').update(verifier).digest('base64url')
    }, openBrowser, lifetime)
    lifetime.throwIfAborted()
    const data = await document(fetchImpl, [meta.token_endpoint], lifetime, new URLSearchParams({
      ...common, ...response, grant_type:'authorization_code', code_verifier:verifier
    }))
    lifetime.throwIfAborted()
    return session(endpoint, data, scopes, fetchImpl)
  } catch { throw fail() }
}
