// Deliberately narrow Streamable HTTP profile. The reviewed tool definitions and
// OAuth session come from the trusted process, never from the renderer or an AI.
// https://modelcontextprotocol.io/specification/2025-11-25/basic/transports
import {publishedResource} from './second-brain-policy.mjs'

const version = '2025-11-25'
const limit = 256 * 1024
const refused = 'Second Brain · connexion interrompue. Vérifie le protocole et les permissions des outils.'
const record = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
const check = ok => { if (!ok) throw Error(refused) }

// Consume only the response to this POST. No independent SSE listener, event
// replay, server requests, or automatic reconnect (a write may have succeeded).
async function readReply(response, id, signal) {
  const mime = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
  check(Number(response.headers.get('content-length')) <= limit)
  if (id === undefined) {
    check(response.status === 202)
    if (!response.body) return
  } else {
    check(response.status === 200 && (mime === 'application/json' || mime === 'text/event-stream'))
  }
  const reader = response.body.getReader()
  const cancel = () => { reader.cancel().catch(() => {}) }
  signal.addEventListener('abort',cancel,{once:true})
  const decoder = new TextDecoder('utf-8',{fatal:true})
  const result = packet => {
    check(record(packet) && packet.jsonrpc === '2.0' && packet.id === id &&
      !('method' in packet) && !('error' in packet) && record(packet.result))
    return packet.result
  }
  let size = 0, pending = '', fields = [], lastCR = false
  function line(text) {
    if (text.startsWith('data:')) fields.push(text.slice(5).replace(/^ /,''))
    else if (text === 'data') fields.push('')
    else if (!text && fields.length) {
      const data = fields.join('\n')
      fields = []
      if (!data) return // An SSE stream may start with a priming event.
      const packet = JSON.parse(data)
      if (record(packet) && packet.jsonrpc === '2.0' && !('id' in packet) &&
          ['notifications/progress','notifications/message'].includes(packet.method)) return
      return result(packet) // Reject list_changed, requests and wrong IDs.
    }
  }
  try {
    while (true) {
      signal.throwIfAborted()
      const {done,value} = await reader.read()
      signal.throwIfAborted()
      if (done) {
        if (id === undefined) return
        check(mime === 'application/json')
        return result(JSON.parse(pending + decoder.decode()))
      }
      size += value.byteLength
      check(size <= limit && (id !== undefined || size === 0))
      const part = decoder.decode(value,{stream:true})
      if (mime !== 'text/event-stream') { pending += part; continue }
      // CR, LF and CRLF, including a CRLF split between UTF-8 chunks.
      let start = 0
      for (let i = 0; i < part.length; i++) {
        const c = part[i]
        if (c === '\r' || c === '\n') {
          if (!(lastCR && c === '\n')) {
            const answer = line(pending + part.slice(start,i))
            if (answer !== undefined) return answer
            pending = ''
          }
          start = i+1
        }
        lastCR = c === '\r'
      }
      pending += part.slice(start)
    }
  } finally {
    signal.removeEventListener('abort',cancel)
    cancel()
  }
}

// Internal framing only. Each session has a private sequence and cannot change
// its identity after initialize. The inventory path never exports this sender.
function poster(endpoint,request,negotiated) {
  let serial = 0, session
  return async function post(method,params,signal) {
    signal.throwIfAborted()
    const id = method === 'notifications/initialized' ? undefined : ++serial
    const headers = {'Content-Type':'application/json',Accept:'application/json, text/event-stream'}
    if (method !== 'initialize') headers['MCP-Protocol-Version'] = negotiated()
    if (session) headers['MCP-Session-Id'] = session
    const body = JSON.stringify({jsonrpc:'2.0',id,method,params})
    check(Buffer.byteLength(body) <= limit)
    let response
    const stopped = Promise.withResolvers()
    const abort = () => stopped.reject(Error(refused))
    signal.addEventListener('abort',abort,{once:true})
    try {
      const pending = Promise.resolve().then(()=>{
        signal.throwIfAborted()
        return request(endpoint,{method:'POST',headers,body,signal,redirect:'error',credentials:'omit',cache:'no-store'})
      })
      // A test adapter or stalled host may ignore cancellation. Drop late replies.
      pending.then(r=>{if(signal.aborted)r.body?.cancel().catch(()=>{})}).catch(()=>{})
      response = await Promise.race([pending,stopped.promise])
      signal.throwIfAborted()
      check(!response.redirected && (!response.url || response.url === endpoint))
      const sid = response.headers.get('MCP-Session-Id')
      if (sid !== null) {
        check(/^[\x21-\x7e]{1,512}$/.test(sid) && (method === 'initialize' || sid === session))
        session = sid
      }
      const result = await readReply(response,id,signal)
      signal.throwIfAborted()
      const echoed = response.headers.get('MCP-Protocol-Version')
      if (echoed !== null) check(echoed === (method === 'initialize' ? result.protocolVersion : negotiated()))
      return result
    } finally {
      signal.removeEventListener('abort',abort)
      if (response?.body && !response.body.locked) response.body.cancel().catch(() => {})
    }
  }
}

const publicName = value => typeof value === 'string' && /^[A-Za-z0-9_][A-Za-z0-9_.-]{0,127}$/.test(value) &&
  !['__proto__','prototype','constructor'].includes(value)
function propertyNames(schema) {
  check(record(schema) && schema.type === 'object')
  if (!Object.hasOwn(schema,'properties')) return []
  check(record(schema.properties))
  const keys = Object.keys(schema.properties)
  check(keys.length <= 64 && keys.every(publicName))
  return keys
}

// Inspect the names of advertised tools and fields only. An inventory is never
// an authorization to run a tool. Never follow references or expose descriptions,
// annotations, defaults, examples, remote errors, IDs or cursors to the UI.
export async function inspectAppMcp(endpoint,auth,{signal}={}) {
  let closed = false
  function close() {
    if (closed) return
    closed = true
    signal?.removeEventListener('abort',close)
    try { Promise.resolve(auth.close()).catch(()=>{}) } catch {}
  }
  try {
    const url = new URL(endpoint)
    check(endpoint === publishedResource || (url.protocol === 'https:' && url.hostname.endsWith('.invalid') &&
      url.href === endpoint && !url.port && !url.username && !url.password && !/[?#]/.test(endpoint)))
    check(typeof auth.request === 'function' && typeof auth.close === 'function')
    const deadline = AbortSignal.any([AbortSignal.timeout(15000),...(signal ? [signal] : [])])
    deadline.throwIfAborted()
    signal?.addEventListener('abort',close,{once:true})
    let accepted
    const post = poster(endpoint,auth.request.bind(auth),()=>accepted)
    const hello = await post('initialize',{
      protocolVersion:version,capabilities:{},clientInfo:{name:'oscar-ia',version:'2.0.0-beta.10'}
    },deadline)
    accepted = hello.protocolVersion
    check([version,'2025-06-18','2025-03-26'].includes(accepted) && record(hello.capabilities?.tools) &&
      typeof hello.serverInfo?.name === 'string' && typeof hello.serverInfo.version === 'string')
    await post('notifications/initialized',undefined,deadline)
    const tools = [], names = new Set(), cursors = new Set()
    let cursor, total = 0
    for (let page = 0; page < 16; page++) {
      const list = await post('tools/list',cursor === undefined ? {} : {cursor},deadline)
      check(Array.isArray(list.tools) && tools.length + list.tools.length <= 256)
      for (const tool of list.tools) {
        check(record(tool) && publicName(tool.name) && !names.has(tool.name))
        names.add(tool.name)
        const inputs = propertyNames(tool.inputSchema)
        const required = Object.hasOwn(tool.inputSchema,'required') ? tool.inputSchema.required : []
        check(Array.isArray(required) && required.length <= inputs.length &&
          new Set(required).size === required.length && required.every(key=>inputs.includes(key)))
        const outputs = Object.hasOwn(tool,'outputSchema') ? propertyNames(tool.outputSchema) : []
        const summary = {name:tool.name,inputs,required,outputs}
        total += JSON.stringify(summary).length
        check(total <= 65536)
        tools.push(summary)
      }
      deadline.throwIfAborted()
      if (!Object.hasOwn(list,'nextCursor')) return {version:accepted,tools,close}
      cursor = list.nextCursor
      check(typeof cursor === 'string' && /^[\x21-\x7e]{1,2048}$/.test(cursor) && !cursors.has(cursor))
      cursors.add(cursor)
    }
    throw Error(refused)
  } catch {
    close()
    throw Error(refused)
  }
}
