import test from 'node:test'
import assert from 'node:assert/strict'
import {rehearseMuseSession,rehearseMuseRefusal} from '../muse-session.mjs'

// Corrupt the local codec only during a synchronous call. The module itself
// exposes no injectable transport, input or host.
function replay(t,mutate,exercise=rehearseMuseSession){
  const parse=JSON.parse,frames=[]
  const codec=t.mock.method(JSON,'parse',line=>{
    const frame=parse(line)
    if(!/^\{[^\r\n]+\}\n$/.test(line))throw Error('NDJSON')
    frames.push(frame)
    mutate?.(frame,frames.length)
    return frame
  })
  try{return {ok:exercise(),frames}}finally{codec.mock.restore()}
}

test('Muse Code · trois trames MSP fictives, aucune connexion ni exécution',t=>{
  const network=t.mock.method(globalThis,'fetch',()=>assert.fail('Réseau interdit'))
  const {ok,frames}=replay(t)
  assert.equal(ok,true)
  assert.equal(frames.length,3)
  assert.deepEqual(frames[0],{jsonrpc:'2.0',id:1,method:'initialize',
    params:{clientInfo:{name:'oscar_demo',version:'0.1.0'}}})
  assert.equal(frames[1].id,frames[0].id)
  assert.equal(frames[1].result.schema.version,1)
  assert.match(frames[1].result.schema.fingerprint,/^sha256:[0-9a-f]{64}$/)
  assert.deepEqual(frames[1].result.grantedCapabilities,[])
  assert.deepEqual(frames[2],{jsonrpc:'2.0',method:'initialized'})
  assert.throws(()=>rehearseMuseSession({}),/MSP refusée/)
  assert.equal(network.mock.callCount(),0)
})

test('Muse Code · rejet immédiat des trames incohérentes, permissions ou erreurs',t=>{
  for(const [index,alter] of [
    [1,x=>x.method='session/start'],[1,x=>x.params.capabilities={}],
    [2,x=>x.id='1'],[2,x=>x.id=2],[2,x=>x.jsonrpc='1.0'],[2,x=>x.error={message:'diagnostic'}],
    [2,x=>x.result.schema.version='1'],[2,x=>x.result.schema.fingerprint='sha256:'+'0'.repeat(64)],
    [2,x=>x.result.experimentalApi=true],[2,x=>x.result.grantedCapabilities.push('userShell')],
    [2,x=>x.result.serverInfo.version='1.4.0'],[2,x=>delete x.result.schema],
    [3,x=>x.id=1],[3,x=>x.params=null]
  ]){
    let seen=0
    assert.throws(()=>replay(t,(frame,n)=>{seen=n;if(n===index)alter(frame)}),
      e=>e.message.includes('MSP refusée') && !e.message.includes('diagnostic'))
    assert.equal(seen,index)
  }
})

test('MSP fictif · notification, demande, refus distinct, acceptation puis résolution',t=>{
  const net=t.mock.method(globalThis,'fetch',()=>assert.fail('Pas de réseau'))
  const {ok,frames}=replay(t,null,rehearseMuseRefusal)
  assert.equal(ok,true)
  assert.deepEqual(frames.map(x=>x.method??'ack'),[
    'approval/requested','approval/request','approval/decide','ack','approval/resolved'])
  const [,request,decision,ack]=frames
  assert.notEqual(request.id,decision.id)
  assert.equal(decision.params.choiceId,'fixture_decline')
  assert.equal(decision.params.choiceId,request.params.availableChoices[0].choiceId)
  assert.deepEqual(decision.params.requirementId,request.params.currentRequirementId)
  assert.match(decision.params.commandId,/^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/)
  assert.equal(ack.id,decision.id)
  assert.equal(net.mock.callCount(),0)
  assert.throws(()=>rehearseMuseRefusal({}),/MSP refusée/)
})
test('MSP fictif · étape périmée, demande inconnue, décision forgée et résolution incohérente refusées',t=>{
  for(const [index,alter] of [
    [1,x=>x.id=2],[2,x=>x.method='approval/requested'],[2,x=>x.params.subject.kind='future'],
    [2,x=>x.params.availableChoices=[]],[2,x=>x.params.currentRequirementId.sourceIndex=0],
    [3,x=>x.params.requirementId.sourceIndex=0],[3,x=>x.params.choiceId='allow_session'],
    [3,x=>x.params.commandId='stale'],[3,x=>x.params.sessionId='other'],[3,x=>x.params.persist=true],
    [4,x=>x.result.terminal=false],[4,x=>x.result.approvalId='other'],[4,x=>x.error={code:-32053}],
    [5,x=>x.method='approval/updated'],[5,x=>x.params.approvalId='other'],[5,x=>x.params.sessionId='other']
  ]){
    let seen=0
    assert.throws(()=>replay(t,(x,n)=>{seen=n;if(index===n)alter(x)},rehearseMuseRefusal),/MSP refusée/)
    assert.equal(seen,index)
  }
})
