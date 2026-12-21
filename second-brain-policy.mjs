// Reviewed SERVER policy only. These profiles must never come from the UI,
// preferences, environment, an MCP description or a project on disk.
// No production deployment has passed the audit in SECOND-BRAIN.md yet.
const reviewed = Object.freeze({read:null, write:null})
export const publishedResource = 'https://inescapable-nexus-brain-sync.base44.app/api/mcp'

const object = properties => ({type:'object',properties,required:Object.keys(properties),additionalProperties:false})
const string = maxLength => ({type:'string',minLength:1,maxLength})
const list = (items,maxItems) => ({type:'array',items,maxItems})
const tool = (name,input,output) => ({name,inputSchema:object(input),outputSchema:object(output)})
const id = string(128)
const title = string(100)
const body = string(4000)
// Target contract, NOT a claim about the existing Base44 deployment.
export function expectedTools(mode){
  const who = tool('oscar_identity',{}, {accountId:id,accountLabel:string(120),access:{type:'string',const:mode}})
  if(mode==='read')return [who,
    tool('oscar_search',{query:string(120)},{results:list(object({id,title}),10)}),
    tool('oscar_read',{id},{id,title,body,allowedProviders:list(string(40),32)})]
  if(mode==='write')return [who,
    tool('oscar_create',{title,body,requestId:string(36)},{created:{type:'boolean'},requestId:string(36)})]
  throw Error('Mode Second Brain inconnu.')
}

function https(value,issuer=false){
  try{
    const url=new URL(value)
    return url.protocol==='https:' && !url.username && !url.password && !url.search && !url.hash &&
      !url.port && (url.href===value || (issuer && url.origin===value))
  }catch{return false}
}

// Native clients cannot enforce least privilege by hiding server tools.
// Support only separately audited, narrowly scoped grants. If the service
// cannot isolate them the operator must deploy separate resources first.
export function profileFor(mode, profiles=reviewed){
  if(mode!=='read' && mode!=='write')return null
  const p=profiles[mode], scope=mode==='read'?'oscar:read':'oscar:create'
  if(!p || p.audienceEnforced!==true || p.accountIsolation!==true || p.isolatedGrant!==true ||
    !(mode==='read'?p.redistributionEnforced===true:p.createOnly===true && p.idempotent===true) ||
    !https(p.endpoint) || !https(p.issuer,true) || typeof p.clientId!=='string' || !p.clientId.trim() ||
    !Array.isArray(p.scopes) || p.scopes.length!==1 || p.scopes[0]!==scope ||
    p.protocolVersion!=='2025-11-25')return null
  return {endpoint:p.endpoint,issuer:p.issuer,clientId:p.clientId,scopes:[scope],
    protocolVersion:p.protocolVersion,tools:expectedTools(mode)}
}

export function desktopBrain(openBrowser){
  return {
    available:mode=>!!profileFor(mode),
    async open(mode,signal){
      const profile=profileFor(mode)
      if(!profile)throw Error('Second Brain · accès non vérifié.')
      const {authorizeBrain}=await import('./second-brain-oauth.mjs')
      const {connectBrainMcp}=await import('./second-brain-mcp.mjs')
      const auth=await authorizeBrain(profile,{openBrowser,signal})
      try{return await connectBrainMcp(profile,auth)}
      catch(error){auth.close();throw error}
    }
  }
}
