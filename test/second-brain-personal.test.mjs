import test from 'node:test'
import assert from 'node:assert/strict'
import {oscarConnector} from '../second-brain-personal.mjs'
import {secondBrain} from '../second-brain.mjs'

// All inputs are synthetic. Even an unexpected fallback must hit the network
// trap, never a service. Do not retain headers, credentials or diagnostics.
const endpoint='https://second-brain.yconlab.net/api/public-routes/oscar'
const credential='os_'+'a'.repeat(48)
const selection=['project','notes','private']
const approved=(draft,indices=[0,1,2])=>({ref:draft.ref,confirmed:true,privateConfirmed:true,indices})
const response=(body,status=200)=>new Response(JSON.stringify(body),{
  status,headers:{'content-type':'application/json'}
})

function fixture(t){
  const unexpected=t.mock.method(globalThis,'fetch',()=>{throw Error('Réseau interdit')})
  const p={version:1,id:'fixture',demo:false,root:'/fiction/studio',name:'Studio fictif',brief:'Créer un générique.',
    team:[{id:'alpha',name:'Fictif',mode:'api',model:'test'}],sessions:[],notes:[
      {id:'one',title:'Format',body:'Carré, 1080 pixels.',shared:true},
      {id:'two',title:'Budget',body:'Budget fictif.',shared:false}
    ]}
  const identity={ok:true,assistant:'oscar',can_read:false,can_write:true}
  const calls=[],checks=[]
  let leaked=false
  const f={p,calls,identity,now:1000}
  const clock=()=>f.now
  function redacted(value){
    const text=JSON.stringify(value)??''
    // Checked in teardown too, so assert.rejects cannot swallow a redaction failure.
    if(text.includes(credential) || text.includes('detail-fictif')){
      leaked=true
      throw Error('Une donnée confidentielle a été divulguée.')
    }
  }
  async function fetchImpl(url,init){
    const headers=new Headers(init.headers)
    const valid=String(url)===endpoint && init.method==='POST' && init.redirect==='error' &&
      init.credentials==='omit' && init.cache==='no-store' && init.referrerPolicy==='no-referrer' &&
      headers.get('x-oscar-key')===credential && headers.get('content-type')?.startsWith('application/json') &&
      !headers.has('authorization') && !headers.has('cookie') && !init.body.includes(credential)
    checks.push(valid)
    if(!valid)throw Error('Requête inattendue')
    const data=JSON.parse(init.body)
    calls.push(data)
    const custom=f.reply?.(data)
    if(custom)return custom
    if(data.action==='connect')return response(identity)
    if(data.action==='remember')return response({ok:true,assistant:'oscar',id:'entry-'+calls.length,
      title:data.title,duplicate:data.title==='Budget',stored_at:'2026-12-01T10:00:00.000Z'})
    throw Error('Action imprévue')
  }
  const brain=secondBrain({connector:oscarConnector({fetchImpl,clock}),clock})
  t.after(()=>{
    brain.disconnect()
    assert.equal(leaked,false)
    assert.equal(unexpected.mock.callCount(),0)
    assert.ok(checks.every(Boolean),'Requête dirigée vers une route ou des en-têtes non autorisés.')
    assert.ok(calls.every(c=>['connect','remember','search'].includes(c.action)))
    for(const c of calls.filter(c=>c.action==='connect'))assert.deepEqual(c,{action:'connect'})
    redacted(p)
  })
  async function call(action,data={}){
    let result
    try{result=await brain.handle(action,{id:p.id,...data},p,()=>p)}
    catch(error){redacted(error.message);throw error}
    redacted(result)
    return result
  }
  const connect=(changes={})=>call('sbConnect',{mode:'write',credential,confirmed:true,...changes})
  return Object.assign(f,{call,connect,preview:()=>call('sbPrepareBatch',{selection}),
    mission:draft=>brain.forMission(p,{ref:draft.ref,confirmed:true},()=>p),
    actions:()=>calls.map(c=>c.action),writes:()=>calls.filter(c=>c.action==='remember')})
}

test('Oscar personnel · connexion sur demande, choix individuel, contrôle avant chaque ajout et aucun rejeu',async t=>{
  const f=fixture(t),before=structuredClone(f.p)
  const status=await f.call('sbStatus')
  assert.equal(status.personal,true)
  assert.equal(status.mode,'off')
  assert.deepEqual(f.calls,[])
  await f.connect()
  const active=await f.call('sbStatus')
  assert.equal(active.mode,'write')
  assert.deepEqual(active.rights,{read:false,write:true})
  const draft=await f.preview()
  assert.deepEqual(draft.entries.map(e=>e.group),selection)
  assert.equal(draft.private,true)
  assert.deepEqual(f.actions(),['connect'])
  draft.entries[0].body='Substitution'
  const payload=approved(draft,[0,2])
  const [first,second]=await Promise.allSettled([f.call('sbCommitBatch',payload),f.call('sbCommitBatch',payload)])
  assert.equal(first.status,'fulfilled')
  assert.equal(second.status,'rejected')
  const result=first.value
  assert.equal(result.sent,2)
  assert.equal(result.duplicates,1)
  assert.equal(result.remaining,0)
  assert.ok(!result.stopped && !result.uncertain)
  assert.equal(result.automatic,false)
  await assert.rejects(f.call('sbCommitBatch',payload))
  assert.deepEqual(f.actions(),['connect','connect','remember','connect','remember'])
  const writes=f.writes()
  for(const entry of writes){
    assert.deepEqual(Object.keys(entry).sort(),['action','content','sensitive','theme','title'])
    assert.equal(typeof entry.theme,'string')
  }
  assert.deepEqual(writes.map(({title,content,sensitive})=>({title,content,sensitive})),[
    {title:f.p.name,content:f.p.brief,sensitive:false},
    {title:f.p.notes[1].title,content:f.p.notes[1].body,sensitive:true}
  ])
  assert.deepEqual(f.p,before)
  await f.call('sbDisconnect')
  assert.equal((await f.call('sbStatus')).mode,'off')
  await assert.rejects(f.preview())
  assert.equal(f.calls.length,5)
})

test('Oscar personnel · clé au format strict, accord explicite et route fixe avant toute requête',async t=>{
  const f=fixture(t)
  for(const invalid of ['',null,credential.slice(1),credential.slice(0,-1),credential+'0',credential.slice(0,-1)+'g']){
    await assert.rejects(f.connect({credential:invalid}))
  }
  for(const changes of [{confirmed:false},{confirmed:1},{mode:'admin'},{endpoint:'https://example.invalid'},
    {assistant:'oscar'},{action:'remember'},{project:f.p},{permissions:['all']}]){
    await assert.rejects(f.connect(changes))
  }
  assert.equal((await f.call('sbStatus')).mode,'off')
  assert.deepEqual(f.calls,[])
})

test('Oscar personnel · identité incohérente, accès refusé ou panne ne déclenchent aucun autre appel',async t=>{
  const f=fixture(t)
  for(const reply of [
    ()=>response({...f.identity,assistant:'muse'}),
    ()=>response({...f.identity,ok:false}),
    ()=>response({...f.identity,can_write:'true'}),
    ()=>new Response('{"ok":true,"assistant":"oscar","can_read":true,"can_write":false,"can_write":true}',
        {headers:{'Content-Type':'application/json'}}),
    ()=>response({message:'detail-fictif'+credential},403),
    ()=>response({message:'detail-fictif'+credential},500),
    ()=>{throw Error('detail-fictif'+credential)}
  ]){
    f.reply=reply
    const before=f.calls.length
    await assert.rejects(f.connect())
    assert.equal((await f.call('sbStatus')).mode,'off')
    await assert.rejects(f.preview())
    assert.deepEqual(f.actions().slice(before),['connect'])
  }
})

test('Oscar personnel · les droits de lecture ne donnent aucun droit de création',async t=>{
  const f=fixture(t)
  Object.assign(f.identity,{can_read:true,can_write:false})
  await f.connect({mode:'read'})
  const status=await f.call('sbStatus')
  assert.equal(status.mode,'read')
  assert.deepEqual(status.rights,{read:true,write:false})
  await assert.rejects(f.preview())
  await assert.rejects(f.call('sbPrepareWrite',{noteId:'one'}))
  await assert.rejects(f.mission({ref:'factice'}))
  assert.deepEqual(f.actions(),['connect'])
})

// Explicit matrix so a change in the connector's intersection logic cannot
// silently expand the permissions the person selected.
for(const [read,write,expected] of [
  [false,false,{read:'restricted',write:'restricted',both:'restricted'}],
  [true, false,{read:'read',      write:'restricted',both:'read'}],
  [false,true, {read:'restricted',write:'write',     both:'write'}],
  [true, true, {read:'read',      write:'write',     both:'both'}]
]){
  for(const [mode,effective] of Object.entries(expected)){
    test(`Oscar personnel · choix ${mode}, droits lecture=${read} écriture=${write} → ${effective}`,async t=>{
      const f=fixture(t),before=structuredClone(f.p)
      Object.assign(f.identity,{can_read:read,can_write:write})
      const active=await f.connect({mode})
      assert.equal(active.mode,effective)
      assert.equal(active.read,effective==='read'||effective==='both')
      assert.equal(active.write,effective==='write'||effective==='both')
      assert.deepEqual(active.rights,{read,write})
      assert.equal(active.httpStatus,200)
      assert.equal(active.checkedAt,f.now)
      if(effective==='restricted')assert.equal((await f.call('sbStatus')).mode,'off')
      else assert.deepEqual(await f.call('sbStatus'),active)
      const search=()=>f.call('sbPrepareSearch',{query:'Palette fictive'})
      if(active.read)assert.ok((await search()).ref)
      else await assert.rejects(search())
      if(active.write)assert.ok((await f.preview()).ref)
      else await assert.rejects(f.preview())
      assert.deepEqual(f.actions(),['connect'])
      assert.deepEqual(f.p,before)
    })
  }
}

test('Oscar personnel · double accès, chaque recherche et chaque ajout exigent leur propre accord',async t=>{
  const f=fixture(t),before=structuredClone(f.p)
  f.identity.can_read=true
  f.reply=data=>data.action==='search'
    ?response({ok:true,assistant:'oscar',results:[{title:'Palette',content:'Bleu fictif.'}]}):undefined
  await assert.rejects(f.connect({mode:'both',confirmed:false}))
  assert.deepEqual(f.actions(),[])
  await f.connect({mode:'both'})
  const search=()=>f.call('sbPrepareSearch',{query:'Palette fictive'})
  const read=(draft,confirmed=true)=>f.call('sbSearch',{ref:draft.ref,confirmed})
  const write=(draft,changes={})=>f.call('sbCommitBatch',{...approved(draft,[2]),...changes})
  const stale=await f.preview(),lookup=await search()
  await assert.rejects(write(stale))
  await assert.rejects(write(lookup))
  await assert.rejects(read(lookup,false))
  await assert.rejects(f.mission(lookup))
  assert.deepEqual(f.actions(),['connect'])
  const confirmed=await search()
  const rows=await read(confirmed)
  assert.equal(rows[0].body,'Bleu fictif.')
  await assert.rejects(read(confirmed))
  await assert.rejects(write(confirmed))
  const staleSearch=await search(),batch=await f.preview()
  await assert.rejects(read(staleSearch))
  await assert.rejects(read(batch))
  await assert.rejects(write(batch,{confirmed:false}))
  await assert.rejects(write(await f.preview(),{privateConfirmed:false}))
  assert.deepEqual(f.actions(),['connect','connect','search'])
  const selected=await f.preview()
  assert.equal((await write(selected)).sent,1)
  await assert.rejects(write(selected))
  await assert.rejects(read(selected))
  assert.deepEqual(f.actions(),['connect','connect','search','connect','remember'])
  assert.deepEqual(f.calls[2],{action:'search',query:'Palette fictive',limit:10})
  assert.equal(f.writes()[0].content,before.notes[1].body)
  assert.equal(f.writes()[0].sensitive,true)
  assert.equal((await f.call('sbStatus')).mode,'both')
  assert.deepEqual(f.p,before)
})

for(const revoked of ['read','write']){
  test(`Oscar personnel · révocation de ${revoked} après aperçu, arrêt sans transfert ni réutilisation`,async t=>{
    const f=fixture(t)
    f.identity.can_read=true
    await f.connect({mode:'both'})
    const lookup=revoked==='read'
    const draft=lookup?await f.call('sbPrepareSearch',{query:'Palette fictive'}):await f.preview()
    const commit=()=>lookup?f.call('sbSearch',{ref:draft.ref,confirmed:true})
      :f.call('sbCommitBatch',approved(draft,[0]))
    f.identity['can_'+revoked]=false
    if(lookup)await assert.rejects(commit())
    else{
      const result=await commit()
      assert.equal(result.sent,0)
      assert.ok(result.stopped && !result.uncertain)
    }
    assert.equal((await f.call('sbStatus')).mode,'off')
    assert.deepEqual(f.actions(),['connect','connect'])
    f.identity['can_'+revoked]=true
    await f.connect({mode:'both'})
    await assert.rejects(commit())
    assert.deepEqual(f.actions(),['connect','connect','connect'])
  })
}

test('Oscar personnel · un nouveau droit côté service ne peut pas élargir une session en cours',async t=>{
  const f=fixture(t)
  Object.assign(f.identity,{can_read:true,can_write:false})
  const active=await f.connect({mode:'both'})
  assert.equal(active.mode,'read')
  const draft=await f.call('sbPrepareSearch',{query:'Palette fictive'})
  f.identity.can_write=true
  await assert.rejects(f.preview())
  await assert.rejects(f.call('sbSearch',{ref:draft.ref,confirmed:true}))
  assert.equal((await f.call('sbStatus')).mode,'off')
  await assert.rejects(f.preview())
  assert.deepEqual(f.actions(),['connect','connect'])
})

test('Oscar personnel · autorisation insuffisante, aucun basculement automatique en lecture',async t=>{
  const f=fixture(t)
  Object.assign(f.identity,{can_read:true,can_write:false})
  const status=await f.connect()
  assert.equal(status.mode,'restricted')
  assert.deepEqual(status.rights,{read:true,write:false})
  await assert.rejects(f.preview())
  await assert.rejects(f.call('sbPrepareSearch',{query:'Studio'}))
  assert.deepEqual(f.actions(),['connect'])
})

test('Oscar personnel · recherche explicite et format inconnu bloqué sans transmission à une mission',async t=>{
  const f=fixture(t)
  Object.assign(f.identity,{can_read:true,can_write:false})
  await f.connect({mode:'read'})
  f.reply=data=>data.action==='search'
    ?response({ok:true,assistant:'oscar',unknown:[{text:'detail-fictif'+credential}]}):undefined
  await assert.rejects(f.call('sbSearch',{query:'Studio',confirmed:true}))
  const draft=await f.call('sbPrepareSearch',{query:'Studio'})
  assert.equal(draft.query,'Studio')
  await assert.rejects(f.call('sbSearch',{ref:draft.ref,confirmed:false}))
  await assert.rejects(f.mission(draft))
  assert.deepEqual(f.actions(),['connect'])
  draft.query='Autre contenu'
  await assert.rejects(f.call('sbSearch',{ref:draft.ref,confirmed:true}))
  assert.deepEqual(f.actions(),['connect','connect','search'])
  assert.deepEqual(f.calls.at(-1),{action:'search',query:'Studio',limit:10})
  assert.equal((await f.call('sbStatus')).mode,'off')
})

test('Oscar personnel · expiration locale de la session même sur un aperçu récent',async t=>{
  const f=fixture(t)
  await f.connect()
  f.now+=29*60_000
  const payload=approved(await f.preview())
  f.now+=60_000
  await assert.rejects(f.call('sbCommitBatch',payload))
  assert.equal((await f.call('sbStatus')).mode,'off')
  assert.deepEqual(f.actions(),['connect'])
})

test('Oscar personnel · annuler l’aperçu ou déconnecter la session invalide le lot avant le plan',async t=>{
  const f=fixture(t)
  await f.connect()
  const first=await f.preview()
  await assert.rejects(f.mission(first))
  await f.call('sbDiscard',{ref:first.ref})
  await assert.rejects(f.call('sbCommitBatch',approved(first)))
  const second=await f.preview()
  await f.call('sbDisconnect')
  await f.connect()
  await assert.rejects(f.call('sbCommitBatch',approved(second)))
  assert.deepEqual(f.actions(),['connect','connect'])
})

test('Oscar personnel · aucun lot élargi, modifié, expiré ou privé sans consentement',async t=>{
  const f=fixture(t)
  await f.connect()
  for(const categories of [[],['logs'],['project','project'],['notes','credentials']]){
    await assert.rejects(f.call('sbPrepareBatch',{selection:categories}))
  }
  for(const extra of [{confirmed:false},{privateConfirmed:false},{indices:[]},{indices:[3]},
    {indices:[0,0]},{indices:['1']},{indices:[-1]},{indices:[0.5]},{entries:[]},{content:'Substitution'}]){
    const draft=await f.preview()
    await assert.rejects(f.call('sbCommitBatch',{...approved(draft),...extra}))
  }
  const changed=await f.preview()
  f.p.notes[0].body='Nouveau texte.'
  await assert.rejects(f.call('sbCommitBatch',approved(changed)))
  const expired=await f.preview()
  f.now+=300000
  await assert.rejects(f.call('sbCommitBatch',approved(expired)))
  assert.deepEqual(f.actions(),['connect'])
})

test('Oscar personnel · révocation entre deux ajouts, bilan partiel et arrêt sans réessai',async t=>{
  const f=fixture(t)
  await f.connect()
  const payload=approved(await f.preview())
  f.reply=data=>data.action==='connect' && f.writes().length===1
    ?response({ok:false,message:'detail-fictif'+credential},401):undefined
  const result=await f.call('sbCommitBatch',payload)
  assert.equal(result.sent,1)
  assert.equal(result.remaining,2)
  assert.ok(result.stopped && !result.uncertain)
  assert.equal(result.automatic,false)
  assert.equal((await f.call('sbStatus')).mode,'off')
  await assert.rejects(f.call('sbCommitBatch',payload))
  assert.deepEqual(f.actions(),['connect','connect','remember','connect'])
})

test('Oscar personnel · le projet et les droits sont revérifiés immédiatement avant chaque envoi',async t=>{
  const f=fixture(t)
  for(const field of ['project','rights']){
    const start=f.calls.length
    await f.connect()
    const payload=approved(await f.preview())
    f.reply=()=>{
      if(field==='project')f.p.notes[0].body='Autre format.'
      else f.identity.can_write=false
    }
    const result=await f.call('sbCommitBatch',payload)
    assert.ok(result.stopped && !result.uncertain)
    assert.equal(result.sent,0)
    assert.equal(result.remaining,3)
    assert.deepEqual(f.actions().slice(start),['connect','connect'])
    f.reply=undefined
  }
})

test('Oscar personnel · reçu ambigu, pas de confirmation inventée ni de nouvelle tentative',async t=>{
  const f=fixture(t)
  await f.connect()
  const payload=approved(await f.preview())
  f.reply=data=>data.action==='remember'?response({ok:true,assistant:'muse',message:'detail-fictif'+credential}):undefined
  const result=await f.call('sbCommitBatch',payload)
  assert.ok(result.stopped && result.uncertain)
  assert.equal(result.sent,0)
  assert.equal(result.automatic,false)
  await assert.rejects(f.call('sbCommitBatch',payload))
  assert.deepEqual(f.actions(),['connect','connect','remember'])
})

test('Base44 · réponse Oscar sans owner, deux refus ne survivent pas à la fermeture',async t=>{
  const f=fixture(t)
  Object.assign(f.identity,{assistant:'Oscar',can_read:false,can_write:false})
  const denied=await f.connect({mode:'both'})
  assert.equal(denied.mode,'restricted')
  assert.deepEqual(denied.rights,{read:false,write:false})
  assert.equal(denied.httpStatus,200)
  assert.ok(!Object.hasOwn(denied,'owner'))
  assert.equal((await f.call('sbStatus')).mode,'off')
  assert.deepEqual(f.actions(),['connect'])
  Object.assign(f.identity,{can_read:true,can_write:true})
  const success=await f.connect({mode:'both'})
  assert.equal(success.mode,'both')
  assert.deepEqual(success.rights,{read:true,write:true})
  assert.deepEqual(f.actions(),['connect','connect'])
})

for(const [status,code] of [[401,'unauthorized'],[403,'forbidden'],[503,'unavailable']]){
  test('Base44 · HTTP '+status+' ne renvoie jamais de droits',async t=>{
    const f=fixture(t)
    f.reply=()=>response(status===401?{error:'Unauthorized'}:{...f.identity,can_read:true},status)
    await assert.rejects(f.connect({mode:'both'}),err=>err.code===code&&!('rights' in err)&&!err.message.includes('Unauthorized'))
    assert.equal((await f.call('sbStatus')).mode,'off')
    assert.deepEqual(f.actions(),['connect'])
  })
}
for(const envelope of [{},{ok:true,assistant:'Oscar'}]){
  test('Base44 · page memories et reçu remember avec enveloppe '+String(!!envelope.ok),async t=>{
    const f=fixture(t)
    Object.assign(f.identity,{assistant:'Oscar',can_read:true,can_write:true})
    f.reply=data=>data.action==='search'?response({...envelope,memories:[
      {id:'private-id',title:'Fiction',content:'Bleu',metadata:'detail-fictif'}
    ],count:1,next_cursor:'fiction-next',has_more:true}):data.action==='remember'?
      response({...envelope,id:'fiction-1',title:data.title,duplicate:false,stored_at:'2026-12-01T10:00:00Z'}):undefined
    const before=structuredClone(f.p)
    await f.connect({mode:'both'})
    const draft=await f.call('sbPrepareSearch',{query:'Palette'})
    const hits=await f.call('sbSearch',{ref:draft.ref,confirmed:true})
    assert.deepEqual(hits,[{id:'1',title:'Fiction',body:'Bleu'}])
    assert.deepEqual(f.calls.at(-1),{action:'search',query:'Palette',limit:10})
    const write=await f.preview()
    assert.equal(f.writes().length,0)
    const result=await f.call('sbCommitBatch',approved(write,[0]))
    assert.equal(result.sent,1)
    assert.equal(result.uncertain,false)
    assert.ok(f.writes()[0].content.trim())
    assert.deepEqual(f.actions(),['connect','connect','search','connect','remember'])
    assert.deepEqual(f.p,before)
  })
}
test('Base44 · réponse vide reconnue et pagination incohérente refusée sans relance',async t=>{
  const f=fixture(t)
  f.identity.can_read=true
  const page={memories:[],count:0,next_cursor:null,has_more:false}
  for(const [index,extra] of [{},{count:-1},{has_more:'false'},{has_more:true},{next_cursor:'a'.repeat(2001)},
    {ok:false},{assistant:'Other'},{results:[]},{error:'Unauthorized'}].entries()){
    f.reply=data=>data.action==='search'?response({...page,...extra}):undefined
    await f.connect({mode:'read'})
    const {ref}=await f.call('sbPrepareSearch',{query:'Palette'})
    const result=f.call('sbSearch',{ref,confirmed:true})
    if(index===0)assert.deepEqual(await result,[])
    else await assert.rejects(result,err=>err.code==='protocol')
    assert.equal(f.actions().filter(a=>a==='search').length,index+1)
  }
})
test('Base44 · 403 lors de l’ajout ne crée ni reçu ni réessai',async t=>{
  const f=fixture(t)
  await f.connect()
  const draft=await f.preview()
  f.reply=data=>data.action==='remember'?response({error:'Forbidden'},403):undefined
  const r=await f.call('sbCommitBatch',approved(draft))
  assert.equal(r.reason,'forbidden')
  assert.equal(r.sent,0)
  assert.equal(r.remaining,3)
  assert.ok(r.stopped&&!r.uncertain&&!r.automatic)
  assert.deepEqual(f.actions(),['connect','connect','remember'])
  assert.equal((await f.call('sbStatus')).mode,'off')
})
