// Standalone in-memory test double. The routes, payloads and access mechanism
// are fictional. Nothing here describes or contacts a deployed Base44 service.
import {randomUUID} from 'node:crypto'

const origin='https://brain-fixture.invalid/'
const fields=(value,names)=>value && Object.getPrototypeOf(value)===Object.prototype &&
  Object.keys(value).length===names.length && names.every(k=>Object.hasOwn(value,k))
const text=(value,n)=>typeof value==='string' && value.trim() && value.length<=n && value.isWellFormed() &&
  !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(value)
const line=(value,n)=>text(value,n) && !/[\r\n\t]/.test(value)
const identifier=value=>typeof value==='string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(value)
const reject=status=>new Response(null,{status})
const denied=()=>Error('Second Brain · simulation indisponible ou action refusée.')

// Test-only authority. The opaque proof never crosses a serialization boundary.
// Only this table determines the simulated owner, connection and integration.
// Operational code receives the adapter below, never the administrative fixtures.
const routes=new Map(['connect','search','remember'].map(action=>[origin+action,action]))
const defaultRights=['search','remember']
function check(value){if(!value)throw denied()}
function validRights(rights){
  return Array.isArray(rights) && rights.length>0 && new Set(rights).size===rights.length &&
    rights.every(r=>defaultRights.includes(r))
}
function owner(index){
  check(Number.isSafeInteger(index) && index>=1 && index<=100)
  return index===1?'offline':'demo-'+index
}
export function keyTestServer({clock=Date.now}={}){
  const grants=new Map(),accounts=new Map(),audit=[]
  function trace(grant,operation,status){
    // No query, note, request body, display name, proof or user-provided field.
    if(audit.length>=256)audit.shift()
    audit.push({operation,status,accountId:grant?.accountId??null,
      connectionId:grant?.connectionId??null,integration:grant?.integration??null})
  }
  function access(grant,operation){
    if(!grant || grant.revoked || clock()>=grant.expiresAt)return 401
    if(grant.integration!=='Oscar' || grant.changed)return 403
    if(operation==='connect')return 200
    if(!grant.connected || !grant.rights.includes(operation==='cache'?'search':operation))return 403
    return 200
  }
  function perform(grant,action,data){
    if(action==='connect'){
      if(!fields(data,[]))return reject(400)
      grant.connected=true
      const {accountId,connectionId,integration,rights,expiresAt}=grant
      return Response.json({accountId,connectionId,integration,rights,expiresAt})
    }
    const {notes,created}=accounts.get(grant.accountId)
    if(action==='search'){
      if(!fields(data,['query']) || !line(data.query,120))return reject(400)
      const query=data.query.trim().toLowerCase()
      return Response.json({results:notes.filter(n=>(n.title+' '+n.body).toLowerCase().includes(query)).slice(0,10)})
    }
    if(action!=='remember' || !fields(data,['title','body','requestId']) || !line(data.title,100) ||
      !text(data.body,4000) || !identifier(data.requestId))return reject(400)
    const {title,body,requestId}=data
    const previous=created.get(requestId)
    if(previous){
      if(previous.title!==title || previous.body!==body)return reject(409)
    }else{
      if(notes.length>=50)return reject(429)
      const note={id:randomUUID(),title,body}
      created.set(requestId,note)
      notes.unshift(note)
    }
    return Response.json({created:true,requestId})
  }
  async function receive(request,proof){
    const grant=grants.get(proof)
    const action=request instanceof Request && request.method==='POST' && routes.get(request.url) || 'unsupported'
    const finish=response=>{trace(grant,action,response.status);return response}
    const status=access(grant,action)
    if(status!==200)return finish(reject(status))
    if(request.headers.get('content-type')!=='application/json' ||
       [...request.headers.keys()].length!==1)return finish(reject(400))
    let data
    try{data=await request.json()}catch{return finish(reject(400))}
    const current=access(grant,action)
    return finish(current===200?perform(grant,action,data):reject(current))
  }
  function issue({account=1,integration='Oscar',rights=defaultRights,ttlMs=3600000}={}){
    check(['Oscar','Muse'].includes(integration) && validRights(rights) && Number.isSafeInteger(ttlMs) && ttlMs>0)
    const accountId=owner(account), proof=Object.freeze(Object.create(null))
    if(!accounts.has(accountId))accounts.set(accountId,{
      notes:[{id:randomUUID(),title:'Studio',body:'Studio · 16:9 · 1920 × 1080'}],created:new Map()
    })
    const grant={accountId,connectionId:randomUUID(),integration,rights:[...rights],expiresAt:clock()+ttlMs,
      connected:false,changed:false,revoked:false}
    grants.set(proof,grant)
    function revoke(){
      grant.revoked=true
      if(![...grants.values()].some(g=>g.accountId===accountId && !g.revoked))accounts.delete(accountId)
    }
    function cacheAllowed(){
      const current=grants.get(proof),status=access(current,'cache')
      trace(current,'cache',status)
      return status===200
    }
    const send=request=>receive(request,proof)
    // Simulate an administrative change. Existing grants must never become
    // valid for a different account, integration or set of rights.
    function change(next){
      if(next.account!==undefined)grant.accountId=owner(next.account)
      if(next.integration!==undefined){
        check(['Oscar','Muse'].includes(next.integration))
        grant.integration=next.integration
      }
      if(next.rights!==undefined){
        check(validRights(next.rights))
        grant.rights=[...next.rights]
      }
      grant.changed=true
    }
    return Object.freeze({send,revoke,change,sandbox:()=>adapter({send,cacheAllowed,revoke,clock})})
  }
  return Object.freeze({...issue(),issue,receive,audit:()=>structuredClone(audit)})
}

export function keySandbox(){
  return keyTestServer().sandbox()
}

function adapter(server){
  const cache=new Map()
  let active=true,busy=false,binding
  function close(){
    active=false
    cache.clear()
    binding=undefined
    server.revoke()
  }
  async function post(operation,body){
    const request=new Request(origin+operation,{method:'POST',credentials:'omit',redirect:'error',
      headers:{'Content-Type':'application/json'},body:JSON.stringify(body)})
    const response=await server.send(request)
    if(response.status===401 || response.status===403)close()
    check(active && response.status===200)
    const result=await response.json()
    check(active)
    return result
  }
  async function call(name,args){
    if(!active || busy)throw denied()
    busy=true
    try{
      if(name==='oscar_identity' && fields(args,[])){
        const identity=await post('connect',{})
        if(!fields(identity,['accountId','connectionId','integration','rights','expiresAt']) ||
          identity.integration!=='Oscar' || !identifier(identity.connectionId) || !line(identity.accountId,128) ||
          !validRights(identity.rights) || !(server.clock()<identity.expiresAt) ||
          (binding && JSON.stringify(identity)!==JSON.stringify(binding))){
          close()
          throw denied()
        }
        binding=identity
        return {accountId:identity.accountId,accountLabel:'Oscar · Simulation',access:'demo'}
      }
      check(binding)
      if(name==='oscar_search' && fields(args,['query'])){
        cache.clear()
        const {results}=await post('search',{query:args.query})
        if(!active)throw denied()
        for(const row of results)cache.set(row.id,row)
        return {results:results.map(({id,title})=>({id,title}))}
      }
      if(name==='oscar_read' && fields(args,['id']) && cache.has(args.id)){
        // An in-process authority check only, no additional HTTP operation.
        if(!server.cacheAllowed()){close();throw denied()}
        return {...cache.get(args.id),allowedProviders:[]}
      }
      if(name==='oscar_create' && fields(args,['title','body','requestId'])){
        const {title,body,requestId}=args
        const receipt=await post('remember',{title,body,requestId})
        if(!active)throw denied()
        return receipt
      }
      throw denied()
    }catch{throw denied()}finally{busy=false}
  }
  return Object.freeze({call,close})
}
