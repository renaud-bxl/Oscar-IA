// Dedicated Oscar HTTP route reported by the service operator. No MCP,
// generic Base44 API key, account selector, cookie, redirect or fallback.
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual as same} from 'node:util'
import {projectEntries,cleanText} from './second-brain-export.mjs'

const endpoint='https://second-brain.yconlab.net/api/public-routes/oscar'
const destination='Cerveau associé à la clé Oscar'
const maxResponse=256*1024
const refused='Second Brain · connexion bloquée. Vérifie la clé Oscar et les droits.'
const changed='Second Brain · aperçu périmé ou modifié. Recommence la sélection.'
const ensure=(ok,message=refused)=>{if(!ok)throw Error(message)}
const object=value=>value!==null&&typeof value==='object'&&Object.getPrototypeOf(value)===Object.prototype
const exact=(d,fields)=>object(d)&&same(Reflect.ownKeys(d).sort(),fields.split(' ').sort())
const line=(s,max)=>typeof s==='string' && s.length<=max && !/[\r\n\t]/.test(s) && cleanText(s)
const access=identity=>({read:identity.can_read,write:identity.can_write})
// Never infer consent from what the key allows. Keep the chosen scope
// independent of the server report, and revalidate the latter before each use.
const enabled=(s,permission)=>!!s&&(s.mode===permission||s.mode==='both')&&s.rights?.[permission]===true
function grantedMode(request,rights){
  const read=(request==='both'||request==='read')&&rights.read
  const write=(request==='both'||request==='write')&&rights.write
  return read&&write?'both':read?'read':write?'write':'restricted'
}
const idOK=v=>typeof v==='string'&&v.trim()&&v.length<=200&&!/[\x00-\x1f]/.test(v)
const isHome=p=>p.demo===true&&p.id==='sb-example'
const briefTTL=300_000,sessionTTL=30*60_000
const validKey=value=>typeof value==='string'&&value.length===51&&/^os_[a-fA-F0-9]{48}$/.test(value)

// Send only predefined codes to the renderer. Never forward a server message,
// error body, exception, credential or any part of an account identifier.
class ServiceFailure extends Error {
  constructor(code){super(refused);this.code=code}
}
export const serviceFailureCode=err=>err instanceof ServiceFailure?err.code:undefined
const safeFailure=(err,fallback)=>new ServiceFailure(serviceFailureCode(err)||fallback)

// Only connect is an authority for permissions. A search page or receipt
// may omit the two envelope fields. If supplied, they must still be valid.
function validEnvelope(result,action){
  ensure(object(result)&&!Object.hasOwn(result,'error'))
  const identity=typeof result.assistant==='string'&&['oscar','oscar ia'].includes(result.assistant.toLowerCase())
  if(Object.hasOwn(result,'ok'))ensure(result.ok===true)
  if(Object.hasOwn(result,'assistant'))ensure(identity)
  if(action==='connect'){ensure(result.ok===true&&identity);return}
  if(action==='search'&&Object.hasOwn(result,'memories')){
    const {memories,count,next_cursor:cursor,has_more:more}=result
    ensure(!Object.hasOwn(result,'items')&&!Object.hasOwn(result,'results'))
    ensure(Array.isArray(memories)&&memories.length<=10&&Number.isSafeInteger(count)&&count>=memories.length&&
      typeof more==='boolean'&&Object.hasOwn(result,'next_cursor')&&
      ((!more&&cursor===null)||(typeof cursor==='string'&&cursor.length<=2000&&(!more||!!cursor.trim()))))
    return
  }
  if(action==='remember'){
    for(const field of ['id','title','duplicate','stored_at'])ensure(Object.hasOwn(result,field))
    return
  }
  // Earlier fixtures used a signed-in response with results/items.
  ensure(action==='search'&&result.ok===true&&identity)
}

// Cross-check the literal booleans in a *validated flat* connect response.
// The contract permits four scalar fields, no commas or colons in any value.
// Never use this second reading to grant access, or retain the response body.
function wireFlags(text){
  const flags=Object.create(null)
  for(const field of text.trim().slice(1,-1).split(',')){
    const pair=/^\s*"((?:[a-z_]|\\u[0-9a-fA-F]{4})+)"\s*:\s*(true|false)\s*$/.exec(field)
    if(!pair)continue
    const name=pair[1].replace(/\\u([\da-f]{4})/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
    if(name!=='can_read'&&name!=='can_write')continue
    ensure(!Object.hasOwn(flags,name))
    flags[name]=pair[2]==='true'
  }
  ensure(typeof flags.can_read==='boolean'&&typeof flags.can_write==='boolean')
  return {can_read:flags.can_read,can_write:flags.can_write}
}

async function decode(response,action,trace){
  const strictIdentity=action==='connect'
  try{
    ensure(!response.redirected&&(!response.url||response.url===endpoint))
    if(trace&&Number.isInteger(response.status)&&response.status>=100&&response.status<=599)
      trace.httpStatus=response.status
    // Reject an HTTP error before parsing a JSON body or looking for rights.
    if(response.status===401)throw new ServiceFailure('unauthorized')
    if(response.status===403)throw new ServiceFailure('forbidden')
    if(!response.ok)throw new ServiceFailure('unavailable')
    ensure((!strictIdentity||response.status===200) &&
      /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')) &&
      Number(response.headers.get('content-length'))<=maxResponse)
    const parts=[]
    let size=0
    for await(const part of response.body){
      size+=part.length
      ensure(size<=maxResponse)
      parts.push(part)
    }
    const text=new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts))
    const result=JSON.parse(text)
    // Only four scalar fields are allowed in a connect reply. None of their valid
    // names or values contains a colon, so an extra separator means ambiguity
    // (including duplicate keys, which JSON.parse alone silently overwrites).
    if(strictIdentity)ensure(exact(result,'ok assistant can_read can_write')&&text.split(':').length===5&&
      typeof result.can_read==='boolean'&&typeof result.can_write==='boolean')
    validEnvelope(result,action)
    if(strictIdentity){
      const wire=wireFlags(text),decoded=access(result)
      if(trace){trace.wire=wire;trace.decoded=decoded}
      if(wire.can_read!==decoded.read||wire.can_write!==decoded.write)throw new ServiceFailure('mismatch')
    }
    return result
  }catch(err){throw safeFailure(err,'protocol')}
  finally{if(response.body&&!response.body.locked)await response.body.cancel().catch(()=>{})}
}

// Only the confirmed first page is requested. Discard pagination metadata
// only. No raw fields, server-supplied URLs, HTML or tool instructions.
function projectResults(reply){
  const lists=['results','items','memories'].filter(k=>Object.hasOwn(reply,k))
  ensure(lists.length===1)
  const rows=reply[lists[0]]
  ensure(Array.isArray(rows)&&rows.length<=10)
  return rows.map((r,i)=>{
    ensure(object(r)&&(!r.title||line(r.title,140))&&typeof r.content==='string'&&
      r.content.length<=8000&&cleanText(r.content))
    return {id:String(i+1),title:r.title||'Souvenir '+(i+1),body:r.content}
  })
}

async function request(fetchImpl,signal,key,payload,trace){
  const body=JSON.stringify(payload)
  ensure(!body.includes(key))
  const response=await fetchImpl(endpoint,{method:'POST',signal,body,redirect:'error',
    credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',
    headers:{'Content-Type':'application/json','Accept':'application/json','X-Oscar-Key':key}})
  const result=await decode(response,payload.action,trace)
  signal.throwIfAborted()
  return result
}

// The two one-shot checks share the same in-flight guard. Neither constructs
// a session or accesses a project. No retry, header fallback, search or write.
export function permissionChecks({fetchImpl=globalThis.fetch,clock=Date.now}={}){
  let pending=false
  async function check(d,diagnose){
    ensure(!pending&&exact(d,'credential confirmed')&&d.confirmed===true&&validKey(d.credential))
    const trace=diagnose?{checkedAt:clock(),httpStatus:null}:undefined
    pending=true
    try{
      const value=await request(fetchImpl,AbortSignal.timeout(15000),d.credential,{action:'connect'},trace)
      if(diagnose)return trace
      const rights=access(value)
      ensure(typeof rights.read==='boolean'&&typeof rights.write==='boolean')
      return {accepted:rights.read&&!rights.write,...rights}
    }catch(err){
      const failure=safeFailure(err,'unavailable')
      if(!diagnose)throw failure
      if(failure.code==='mismatch')return {...trace,issue:'mismatch'}
      return {checkedAt:trace.checkedAt,httpStatus:trace.httpStatus,issue:failure.code}
    }
    finally{pending=false}
  }
  return {readOnly:d=>check(d,false),diagnose:d=>check(d,true)}
}
export const readOnlyProbe=options=>permissionChecks(options).readOnly

// No key in the URL, filesystem, status object, pending approvals or logs.
// A fixed local lifetime is an Oscar limit, not a server expiry claim.
export function oscarConnector({fetchImpl=globalThis.fetch,clock=Date.now}={}){
  let session,pending,sessionTimer,previewTimer,busy=false
  function discard(){clearTimeout(previewTimer);pending=undefined}
  function disconnect(){
    discard()
    clearTimeout(sessionTimer)
    const old=session
    session=undefined
    if(old){old.key=undefined;old.controller.abort();old.sent.clear()}
  }
  function expire(){
    if(session&&(clock()>=session.until||clock()<session.start))disconnect()
  }
  function status(p){
    expire()
    const active=session?.rights?session:null
    return {personal:true,homeOnly:isHome(p),mode:active?.mode||'off',account:active?destination:'',
      read:enabled(active,'read'),write:enabled(active,'write'),...(active?{rights:{...active.rights},checkedAt:active.checkedAt,httpStatus:200}:{})}
  }
  function valid(s){expire();ensure(s&&session===s&&!s.controller.signal.aborted)}
  async function post(s,payload){
    valid(s)
    const signal=AbortSignal.any([s.controller.signal,AbortSignal.timeout(15000)])
    try{
      const result=await request(fetchImpl,signal,s.key,payload)
      valid(s)
      return result
    }catch(err){
      if(s===session)disconnect()
      throw safeFailure(err,'unavailable')
    }
  }
  async function verify(s){
    const value=await post(s,{action:'connect'})
    const rights=access(value)
    if(s.rights&&!same(s.rights,rights)){
      if(s===session)disconnect()
      throw new ServiceFailure('changed')
    }
    s.rights=rights
    s.checkedAt=clock()
  }
  async function connect(d,p){
    ensure(exact(d,'id mode credential confirmed')&&d.confirmed===true&&['write','read','both'].includes(d.mode))
    ensure(validKey(d.credential),'Format de clé Oscar invalide. Aucun envoi.')
    disconnect()
    const start=clock()
    const s=session={key:d.credential,controller:new AbortController(),start,until:start+sessionTTL,sent:new Set()}
    sessionTimer=setTimeout(disconnect,sessionTTL).unref()
    await verify(s)
    valid(s)
    s.mode=grantedMode(d.mode,s.rights)
    // Show an explicit negative result once. It must not survive panel closure
    // as a stale session, nor block the next user-approved verification.
    const receipt=status(p)
    if(s.mode==='restricted')disconnect()
    return receipt
  }
  function preview(s,p,kind,value){
    discard()
    const start=clock(),ref=randomUUID()
    pending={s,id:p.id,root:p.root,updated:p.updated,kind,start,until:start+briefTTL,ref,...value}
    previewTimer=setTimeout(discard,briefTTL).unref()
    const view=kind==='batch'?{entries:value.entries,private:value.entries.some(e=>e.group==='private')}:{query:value.query}
    return structuredClone({ref,account:destination,mode:s.mode,...view})
  }
  function checkCurrent(item,p){
    valid(item.s)
    ensure(!p.demo&&p.id===item.id&&p.root===item.root&&p.updated===item.updated&&
      clock()>=item.start&&clock()<item.until,changed)
    if(item.kind==='batch')ensure(same(projectEntries(p,item.selection),item.all),changed)
  }
  function take(s,d,kind,p){
    const item=pending
    ensure(d.confirmed===true&&item?.ref===d.ref&&item?.s===s&&item.kind===kind,changed)
    discard()
    checkCurrent(item,p)
    return item
  }
  async function send(s,d,p,latest){
    ensure(exact(d,'id ref confirmed privateConfirmed indices')&&typeof d.privateConfirmed==='boolean')
    const item=take(s,d,'batch',p)
    const {indices}=d
    ensure(Array.isArray(indices)&&indices.length>0&&indices.length<=item.entries.length&&
      new Set(indices).size===indices.length&&Array.from(indices).every(i=>
        Number.isSafeInteger(i)&&i>=0&&i<item.entries.length),changed)
    const entries=indices.map(i=>item.entries[i])
    ensure(!entries.some(e=>e.group==='private')||d.privateConfirmed,'Confirme les notes privées.')
    let sent=0,duplicates=0,inFlight=false
    try{
      for(const entry of entries){
        checkCurrent(item,latest())
        await verify(s)
        checkCurrent(item,latest())
        const {title,body:content,group}=entry
        // The API has no documented client-supplied request ID. Never retry
        // a write, even on a timeout or an unreadable receipt.
        inFlight=true
        const result=await post(s,{action:'remember',title,content,theme:'projects',sensitive:group==='private'})
        ensure(idOK(result.id)&&typeof result.duplicate==='boolean'&&
          typeof result.title==='string'&&result.title.length<=140&&
          (result.duplicate||result.title===title)&&typeof result.stored_at==='string'&&
          Number.isFinite(Date.parse(result.stored_at)))
        inFlight=false
        sent++
        if(result.duplicate)duplicates++
        s.sent.add(JSON.stringify(entry))
      }
    }catch(err){
      if(s===session)disconnect()
      const reason=serviceFailureCode(err)
      const uncertain=inFlight&&reason!=='unauthorized'&&reason!=='forbidden'
      return {sent,duplicates,remaining:entries.length-sent-Number(uncertain),uncertain,stopped:true,automatic:false,
        ...(reason?{reason}:{})}
    }
    return {sent,duplicates,remaining:0,uncertain:false,stopped:false,automatic:false}
  }
  async function perform(action,d,p,latest){
    if(action==='sbConnect')return connect(d,p)
    const s=session
    valid(s)
    ensure(p.demo===false&&!isHome(p))
    if(action==='sbPrepareBatch'||action==='sbCommitBatch'){
      ensure(enabled(s,'write'))
      if(action==='sbCommitBatch')return send(s,d,p,latest)
      ensure(exact(d,'id selection'))
      discard()
      const selection=structuredClone(d.selection)
      const all=projectEntries(p,selection)
      const entries=all.filter(e=>!s.sent.has(JSON.stringify(e)))
      ensure(entries.length,'Ces éléments ont déjà été confirmés dans cette session.')
      return preview(s,p,'batch',{selection,all,entries})
    }
    ensure(enabled(s,'read'))
    if(action==='sbPrepareSearch'){
      discard()
      ensure(exact(d,'id query')&&line(d.query,120),'Recherche vide, trop longue ou sensible.')
      return preview(s,p,'search',{query:d.query.trim()})
    }
    ensure(action==='sbSearch'&&exact(d,'id ref confirmed'))
    const item=take(s,d,'search',p)
    await verify(s)
    checkCurrent(item,latest())
    const reply=await post(s,{action:'search',query:item.query,limit:10})
    checkCurrent(item,latest())
    try{return projectResults(reply)}catch{disconnect();throw Error('Second Brain · format de recherche non reconnu.')}
  }
  return {personal:true,disconnect,async handle(action,d,p,latest){
    ensure(p.id===d?.id&&(p.demo===false||isHome(p)))
    if(action==='sbStatus')return status(p)
    if(action==='sbDisconnect'){disconnect();return status(p)}
    if(action==='sbDiscard'){if(pending?.ref===d.ref&&pending?.id===p.id)discard();return true}
    ensure(!busy,'Second Brain · opération en cours.')
    busy=true
    try{return await perform(action,d,p,latest)}finally{busy=false}
  }}
}
