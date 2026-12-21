// Deliberately narrow Streamable HTTP profile. The reviewed tool definitions and
// OAuth session come from the trusted process, never from the renderer or an AI.
// https://modelcontextprotocol.io/specification/2025-11-25/basic/transports
import {isDeepStrictEqual} from 'node:util'

const version = '2025-11-25'
const limit = 256 * 1024
const refused = 'Second Brain · connexion interrompue. Vérifie le protocole et les permissions des outils.'
const record = value => value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
const check = ok => { if (!ok) throw Error(refused) }

// Only the small, reviewed schema subset in second-brain-policy.mjs. Never
// evaluate remote schemas, follow references, or coerce unknown fields.
function validate(value,schema) {
  const {type,properties,required,additionalProperties,minLength,maxLength,items,maxItems,...rest} = schema
  check(Object.keys(rest).every(key => key === 'const' && value === rest.const))
  if (type === 'string') {
    return check(typeof value === 'string' && value.isWellFormed() &&
      value.length >= (minLength ?? 0) && value.length <= (maxLength ?? limit))
  }
  if (type === 'boolean') return check(typeof value === 'boolean')
  if (type === 'array') {
    check(Array.isArray(value) && value.length <= maxItems)
    for (const item of value) validate(item,items)
    return
  }
  check(type === 'object' && record(value) && additionalProperties === false &&
    record(properties) && required.every(key => Object.hasOwn(value,key)))
  for (const key of Object.keys(value)) {
    check(Object.hasOwn(properties,key))
    validate(value[key],properties[key])
  }
}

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

export async function connectBrainMcp({endpoint,tools,protocolVersion}, {request,close:closeSession}) {
  const lifetime = new AbortController()
  const deadline = () => AbortSignal.any([lifetime.signal,AbortSignal.timeout(15000)])
  let serial = 0, session, busy = false
  const allowed = new Map()
  function close() {
    if (lifetime.signal.aborted) return
    lifetime.abort()
    session = undefined
    try { Promise.resolve(closeSession()).catch(() => {}) } catch {}
  }
  async function post(method,params,signal) {
    signal.throwIfAborted()
    const id = method === 'notifications/initialized' ? undefined : ++serial
    const headers = {'Content-Type':'application/json',Accept:'application/json, text/event-stream'}
    if (method !== 'initialize') headers['MCP-Protocol-Version'] = version
    if (session) headers['MCP-Session-Id'] = session
    const body = JSON.stringify({jsonrpc:'2.0',id,method,params})
    check(Buffer.byteLength(body) <= limit)
    const response = await request(endpoint,{method:'POST',headers,body,signal,redirect:'error',credentials:'omit',cache:'no-store'})
    try {
      signal.throwIfAborted()
      check(!response.redirected && (!response.url || response.url === endpoint))
      const sid = response.headers.get('MCP-Session-Id')
      if (sid !== null) {
        check(/^[\x21-\x7e]{1,512}$/.test(sid) && (method === 'initialize' || sid === session))
        session = sid
      }
      const result = await readReply(response,id,signal)
      signal.throwIfAborted()
      return result
    } finally {
      if (response.body && !response.body.locked) response.body.cancel().catch(() => {})
    }
  }
  async function verifyTools(signal) {
    const missing = new Set(allowed.keys()), cursors = new Set()
    let cursor
    for (let page = 0; page < 16; page++) {
      const list = await post('tools/list',cursor === undefined ? {} : {cursor},signal)
      check(Array.isArray(list.tools))
      for (const item of list.tools) {
        check(record(item) && missing.delete(item.name))
        const audited = allowed.get(item.name)
        check(isDeepStrictEqual(item.inputSchema,audited.inputSchema) &&
          isDeepStrictEqual(item.outputSchema,audited.outputSchema) &&
          item.annotations?.destructiveHint !== true &&
          (!item.execution || item.execution.taskSupport === 'forbidden'))
      }
      if (!('nextCursor' in list)) return check(missing.size === 0)
      cursor = list.nextCursor
      check(typeof cursor === 'string' && cursor.length > 0 && cursor.length <= 2048 && !cursors.has(cursor))
      cursors.add(cursor)
    }
    throw Error(refused)
  }
  try {
    const url = new URL(endpoint)
    check(protocolVersion === version && url.protocol === 'https:' && url.href === endpoint &&
      !url.username && !url.password && !url.search && !url.hash && Array.isArray(tools) && tools.length > 0)
    for (const item of structuredClone(tools)) {
      check(typeof item.name === 'string' && /^[a-zA-Z0-9_.-]{1,128}$/.test(item.name) &&
        !allowed.has(item.name) && item.inputSchema?.type === 'object' && item.outputSchema?.type === 'object')
      allowed.set(item.name,item)
    }
    const signal = deadline()
    const hello = await post('initialize',{
      protocolVersion:version,capabilities:{},clientInfo:{name:'oscar-ia',version:'2.0.0-beta.10'}
    },signal)
    check(hello.protocolVersion === version && record(hello.capabilities?.tools) &&
      Object.keys(hello.capabilities).every(key => ['tools','logging'].includes(key)) &&
      typeof hello.serverInfo?.name === 'string' && typeof hello.serverInfo.version === 'string')
    await post('notifications/initialized',undefined,signal)
    await verifyTools(signal)
  } catch {
    close()
    throw Error(refused)
  }

  return Object.freeze({
    close,
    async call(name,args) {
      check(!lifetime.signal.aborted && !busy && allowed.has(name) && record(args))
      busy = true
      try {
        // Caller also validates business fields and account rights. Take the
        // submitted snapshot before awaiting the live inventory check.
        const params = {name,arguments:structuredClone(args)}, signal = deadline()
        const definition = allowed.get(name)
        validate(params.arguments,definition.inputSchema)
        await verifyTools(signal)
        const reply = await post('tools/call',params,signal)
        check((!('isError' in reply) || reply.isError === false) && record(reply.structuredContent))
        validate(reply.structuredContent,definition.outputSchema)
        return reply.structuredContent
      } catch {
        close()
        throw Error(refused)
      } finally {
        busy = false
      }
    }
  })
}
