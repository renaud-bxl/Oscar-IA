import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {permissionChecks,oscarConnector} from '../second-brain-personal.mjs'

const fake=()=>({credential:'os_'+randomBytes(24).toString('hex'),confirmed:true})
const clock=()=>1800000000000
const json=text=>new Response(text,{headers:{'Content-Type':'application/json; charset=utf-8'}})
for(const read of [true,false])for(const write of [true,false]){
  test('Diagnostic · comparaison des booléens reçus et décodés '+read+'/'+write,async()=>{
    let calls=0
    const d=fake()
    const {diagnose}=permissionChecks({clock,fetchImpl:async(url,opt)=>{
      calls++
      assert.equal(url,'https://second-brain.yconlab.net/api/public-routes/oscar')
      assert.equal(opt.method,'POST')
      assert.equal(opt.redirect,'error')
      assert.equal(opt.credentials,'omit')
      assert.equal(opt.cache,'no-store')
      assert.equal(opt.body,'{"action":"connect"}')
      assert.ok(opt.headers['X-Oscar-Key']===d.credential)
      assert.deepEqual(Object.keys(opt.headers).sort(),['Accept','Content-Type','X-Oscar-Key'])
      return json('{\n "can_write" : '+write+', "ok":true, "assistant":"Oscar", "\\u0063an_read":'+read+' }')
    }})
    const result=await diagnose(d)
    assert.equal(calls,1)
    assert.deepEqual(result,{httpStatus:200,checkedAt:clock(),wire:{can_read:read,can_write:write},decoded:{read,write}})
  })
}
test('Diagnostic · ni identifiant, ni réponse brute, ni autorisation en cas d’erreur',async()=>{
  const d=fake()
  const base={ok:true,assistant:'Oscar',can_read:true,can_write:true}
  const sensitive='PRIVATE_TEST_DETAIL'
  for(const [httpStatus,issue,fixture] of [
    [401,'unauthorized',()=>Response.json(base,{status:401})],
    [403,'forbidden',()=>Response.json(base,{status:403})],
    [503,'unavailable',()=>new Response(sensitive,{status:503})],
    [200,'protocol',()=>Response.json({...base,other:d.credential,detail:sensitive})],
    [200,'protocol',()=>Response.json({...base,can_read:'true'})],
    [200,'protocol',()=>Response.json({...base,assistant:sensitive})],
    [200,'protocol',()=>json('{"ok":true,"assistant":"Oscar","can_read":false,"can_read":true,"can_write":true}')],
    [200,'protocol',()=>json('{"ok":true,"assistant":"Oscar","can_read":true}')],
    [200,'protocol',()=>Response.json({data:base})],
    [200,'protocol',()=>json(sensitive)],
    [null,'unavailable',()=>{throw Error(d.credential+sensitive)}]
  ]){
    let calls=0
    const {diagnose}=permissionChecks({clock,fetchImpl:async()=>{calls++;return fixture()}})
    const result=await diagnose(d)
    assert.ok(!JSON.stringify(result).includes(d.credential)&&!JSON.stringify(result).includes(sensitive))
    assert.deepEqual(result,{checkedAt:clock(),issue,httpStatus})
    assert.equal(calls,1)
  }
})
test('Diagnostic · accord obligatoire, aucune donnée additionnelle, aucune requête simultanée',async()=>{
  let calls=0,finish
  const checks=permissionChecks({fetchImpl:async()=>{calls++;return new Promise(done=>{finish=done})}})
  for(const extra of [{confirmed:false},{confirmed:1},{credential:''},{id:'fiction'},{query:'fiction'},{mode:'both'}])
    await assert.rejects(checks.diagnose({...fake(),...extra}))
  assert.equal(calls,0)
  const report=checks.diagnose(fake())
  await assert.rejects(checks.diagnose(fake()))
  await assert.rejects(checks.readOnly(fake()))
  finish(Response.json({ok:true,assistant:'Oscar',can_read:false,can_write:false}))
  assert.equal((await report).decoded.read,false)
  assert.equal(calls,1)
})
test('Diagnostic · divergence simulée après lecture du JSON, session normale bloquée',async()=>{
  const original=JSON.parse
  const text='{"ok":true,"assistant":"Oscar","can_read":false,"can_write":false}'
  const fetchImpl=async()=>json(text)
  const client=oscarConnector({fetchImpl})
  const project={id:'sb-example',demo:true}
  try{
    JSON.parse=(value,...args)=>value===text?{...original(value),can_read:true}:original(value,...args)
    const result=await permissionChecks({fetchImpl,clock}).diagnose(fake())
    assert.deepEqual(result,{checkedAt:clock(),httpStatus:200,issue:'mismatch',
      wire:{can_read:false,can_write:false},decoded:{read:true,write:false}})
    await assert.rejects(client.handle('sbConnect',{...fake(),id:project.id,mode:'both'},project),e=>e.code==='mismatch')
    assert.equal((await client.handle('sbStatus',{id:project.id},project)).mode,'off')
  }finally{JSON.parse=original;client.disconnect()}
})
