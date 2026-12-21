import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomBytes} from 'node:crypto'
import {readOnlyProbe} from '../second-brain-personal.mjs'

const dummy=()=>({credential:'os_'+randomBytes(24).toString('hex'),confirmed:true})
const reply={ok:true,assistant:'Oscar IA',can_read:true,can_write:false}

test('Sonde · aucun appel sans accord, format exact et absence de données annexes',async()=>{
  let count=0
  const check=readOnlyProbe({fetchImpl:async()=>{count++}})
  for(const payload of [{},{...dummy(),confirmed:1},{...dummy(),confirmed:false},{...dummy(),id:'example'},
    {...dummy(),credential:'os_'},{...dummy(),query:'inventé'},{...dummy(),mode:'read'}])
    await assert.rejects(check(payload))
  assert.equal(count,0)
})
for(const [read,write] of [[true,false],[true,true],[false,true],[false,false]]){
  test('Sonde · un seul POST, aucune session, lecture='+read+' ajout='+write,async()=>{
    const input=dummy()
    let count=0
    const check=readOnlyProbe({fetchImpl:async(url,opt)=>{
      count++
      assert.equal(url,'https://second-brain.yconlab.net/api/public-routes/oscar')
      assert.equal(opt.method,'POST')
      assert.equal(opt.body,'{"action":"connect"}')
      assert.equal(opt.redirect,'error')
      assert.equal(opt.credentials,'omit')
      assert.equal(opt.cache,'no-store')
      assert.equal(opt.referrerPolicy,'no-referrer')
      assert.equal(opt.headers['Content-Type'],'application/json')
      assert.ok(opt.headers['X-Oscar-Key']===input.credential)
      assert.ok(opt.signal instanceof AbortSignal)
      return Response.json({...reply,can_read:read,can_write:write})
    }})
    assert.deepEqual(await check(input),{accepted:read&&!write,read,write})
    assert.equal(count,1)
  })
}
test('Sonde · redirection, erreurs, réponse ambiguë ou autre assistant refusés sans détail ni relance',async()=>{
  for(const fail of [
    ()=>Response.json({...reply,assistant:'Autre'}),
    ()=>Response.json({...reply,can_read:1}),
    ()=>Response.json({...reply,can_write:'false'}),
    ()=>Response.json({...reply,ok:false}),
    ()=>Response.json({...reply,account:'PRIVATE'}),
    ()=>Response.redirect('https://example.invalid'),
    ()=>new Response('{"ok":true,"assistant":"oscar","can_read":true,"can_write":true,"can_write":false}',{headers:{'Content-Type':'application/json'}}),
    ()=>new Response('PRIVATE',{status:401}),
    ()=>{throw Error('PRIVATE')}
  ]){
    let n=0
    const check=readOnlyProbe({fetchImpl:async()=>{n++;return fail()}})
    await assert.rejects(check(dummy()),e=>e.message==='Second Brain · connexion bloquée. Vérifie la clé Oscar et les droits.')
    assert.equal(n,1)
  }
})
test('Sonde · demandes concurrentes refusées',async()=>{
  let n=0,send
  const check=readOnlyProbe({fetchImpl:async()=>{n++;return new Promise(r=>{send=r})}})
  const first=check(dummy())
  await assert.rejects(check(dummy()))
  send(Response.json(reply))
  assert.equal((await first).accepted,true)
  assert.equal(n,1)
})
