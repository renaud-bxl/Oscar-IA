// Synthetic startup, based on the Muse Code SDK 1.5 wire guide.
// https://meta-models.github.io/muse-code-sdk/1.5/guides/msp-wire/
// https://meta-models.github.io/muse-code-sdk/1.5/cookbook/handle-a-fingerprint-mismatch/
// This checks a subset of InitializeResult, not the full generated schema.
// Fixture pin only. No schema has been exported from a real Muse host.
const fingerprint='sha256:0251a12c0c7b246b76f8c1b12ab28387707090f6f53dd30ae58ab9823ebaba53'
const fail=()=>{throw Error('Muse Code · simulation du protocole MSP refusée.')}
function check(valid){if(!valid)fail()}
function shape(value,names){
  check(value && Object.getPrototypeOf(value)===Object.prototype &&
    Object.keys(value).length===names.length && names.every(k=>Object.hasOwn(value,k)))
}
function frame(object){
  // One UTF-8 NDJSON record in memory, no connection or process.
  const line=JSON.stringify(object)+'\n'
  check(line.indexOf('\n')===line.length-1)
  let decoded
  try{decoded=JSON.parse(line)}catch{fail()}
  check(decoded?.jsonrpc==='2.0')
  return decoded
}

export function rehearseMuseSession(){
  check(arguments.length===0)
  const request=frame({jsonrpc:'2.0',id:1,method:'initialize',
    params:{clientInfo:{name:'oscar_demo',version:'0.1.0'}}})
  shape(request,['jsonrpc','id','method','params'])
  shape(request.params,['clientInfo'])
  shape(request.params.clientInfo,['name','version'])
  check(request.id===1 && request.method==='initialize' &&
    request.params.clientInfo.name==='oscar_demo' && request.params.clientInfo.version==='0.1.0')

  const response=frame({jsonrpc:'2.0',id:1,result:{
    experimentalApi:false,grantedCapabilities:[],museHome:'/fiction/.muse',
    platformFamily:'unix',platformOs:'linux',userAgent:'simulation/1.5.0',
    serverInfo:{name:'simulation',version:'1.5.0'},schema:{version:1,fingerprint}
  }})
  shape(response,['jsonrpc','id','result'])
  check(response.id===request.id)
  const result=response.result
  shape(result,['experimentalApi','grantedCapabilities','museHome','platformFamily','platformOs',
    'userAgent','serverInfo','schema'])
  shape(result.schema,['version','fingerprint'])
  shape(result.serverInfo,['name','version'])
  // A strict pin is a local invariant of this single fixed fixture.
  check(result.schema.version===1 && result.schema.fingerprint===fingerprint &&
    result.serverInfo.name==='simulation' && result.serverInfo.version==='1.5.0' &&
    result.experimentalApi===false && Array.isArray(result.grantedCapabilities) && !result.grantedCapabilities.length)

  const ready=frame({jsonrpc:'2.0',method:'initialized'})
  shape(ready,['jsonrpc','method'])
  check(ready.method==='initialized')
  return true
}

// No process, no transport and no live approval surface. This deliberately
// restricted exercise models a human REFUSAL only, using normalized fixture
// events. It does not claim conformance to the full generated MSP schema.
// https://meta-models.github.io/muse-code-sdk/1.5/guides/msp-concepts/approvals/
export function rehearseMuseRefusal(){
  check(arguments.length===0)
  const sessionId='01981234-0000-7000-8000-000000000001'
  const approvalId='01981234-0000-7000-8000-000000000002'
  const commandId='01981234-0000-7000-8000-000000000003'
  const requirement={approvalId,sourceIndex:1}
  const choice='fixture_decline'
  // Only the fields needed for the exercise are represented. A view event
  // is never a request. Its occurrence cannot trigger a decision.
  const view=frame({jsonrpc:'2.0',method:'approval/requested',params:{sessionId,approvalId}})
  check(view.method==='approval/requested' && !Object.hasOwn(view,'id') &&
    view.params.sessionId===sessionId && view.params.approvalId===approvalId)
  const request=frame({jsonrpc:'2.0',id:'s1',method:'approval/request',params:{
    sessionId,approvalId,currentRequirementId:requirement,subject:{kind:'shell'},
    availableChoices:[{choiceId:choice}]}})
  const p=request.params
  check(request.id==='s1' && request.method==='approval/request' && p?.sessionId===sessionId &&
    p.approvalId===approvalId && p.subject?.kind==='shell' &&
    p.currentRequirementId?.approvalId===approvalId && p.currentRequirementId.sourceIndex===1 &&
    Array.isArray(p.availableChoices) && p.availableChoices.length===1 && p.availableChoices[0]?.choiceId===choice)
  // A local presentation receipt never chooses a grant or authorizes a tool.
  // The fake decision is a separate command, with the current stage reference.
  const decision=frame({jsonrpc:'2.0',id:'c2',method:'approval/decide',params:{
    sessionId,commandId,approvalId,requirementId:p.currentRequirementId,choiceId:choice}})
  const d=decision.params
  shape(decision,['jsonrpc','id','method','params'])
  shape(d,['sessionId','commandId','approvalId','requirementId','choiceId'])
  shape(d.requirementId,['approvalId','sourceIndex'])
  check(decision.method==='approval/decide' && decision.id==='c2' && d.commandId===commandId &&
    d.sessionId===sessionId && d.approvalId===approvalId && d.choiceId===choice &&
    d.requirementId.approvalId===approvalId && d.requirementId.sourceIndex===1)
  const ack=frame({jsonrpc:'2.0',id:'c2',result:{commandId,approvalId,status:'accepted',terminal:true}})
  shape(ack,['jsonrpc','id','result'])
  check(ack.id===decision.id && ack.result?.commandId===commandId && ack.result.approvalId===approvalId &&
    ack.result.status==='accepted' && ack.result.terminal===true)
  // Admission alone never closes the pending request.
  const resolved=frame({jsonrpc:'2.0',method:'approval/resolved',params:{sessionId,approvalId}})
  check(resolved.method==='approval/resolved' && !Object.hasOwn(resolved,'id') &&
    resolved.params?.sessionId===sessionId && resolved.params.approvalId===approvalId)
  return true
}
