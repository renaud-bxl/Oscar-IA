import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {secondBrain} from '../second-brain.mjs'
import {oscarConnector} from '../second-brain-personal.mjs'
import {exampleProject} from '../second-brain-example.mjs'

// No account, secret, browser, project store or native bridge in this VM.
const script=readFileSync(new URL('../public/second-brain.js',import.meta.url),'utf8')
const entries=['notes','private','decisions','creations'].map((group,i)=>({group,title:'Titre '+i,body:'<studio> '+i}))
const account='Studio fictif'
const receipt={sent:2,duplicates:1,remaining:0,stopped:false,uncertain:false,automatic:false}
function screen(t,{lang='fr',personal=true,mode='off',rights={read:true,write:true},outcome=receipt,blocked=false,native=false,noProject=false,simulation=false,demoProject=false,notes=[],host}={}){
  const project={id:'fixture',demo:demoProject,name:'Studio',team:[],notes,brief:'Exemple'},initial=structuredClone(project)
  const events={},calls=[],dialog={open:false}
  let html='',els={},checked=false
  const status=()=>({personal,mode,rights,read:mode==='read'||mode==='both',write:mode==='write'||mode==='both',homeOnly:noProject,account:mode==='off'?'':account})
  const view=()=>html
  const ctx=createContext({
    p:noProject?null:project,dialog,structuredClone,document:{addEventListener:(key,handler)=>events[key]=handler},
    base:{simulation},...(native?{window:{oscarNative:()=>assert.fail('Pas de pont natif')}}:{}),
    btn:(action,title,i,c,v='',attr='')=>'<button data-do="'+action+'" data-val="'+v+'" '+attr+'>'+title+'</button>',
    icon:()=>'',L:(fr,en,nl)=>({fr,en,nl})[lang],$:q=>els[q],all:q=>els[q]||[],
    e:s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    modal:(title,body,foot)=>{
      html=title+body+foot
      dialog.open=true
      els={}
      for(const [,id] of html.matchAll(/ id="(sb\w+)"/g))els['#'+id]={id,value:'',checked:false,focus(){}}
      for(const [,action] of html.matchAll(/data-do="(sb\w+)"/g))els['[data-do='+action+']']={disabled:true}
    },
    rpc:async(action,payload={})=>{
      // Check only that a throwaway marker arrives on exactly this operation.
      // Never retain its value with the recorded calls.
      const {credential,...safe}=payload
      calls.push({action,data:structuredClone(safe)})
      if(host)return host(action,structuredClone(payload),project)
      if(action==='helpLink'){assert.deepEqual({...payload},{id:'second-brain'});return true}
      if(action==='sbConnect'){
        checked=credential==='os_'+'0'.repeat(48) && payload.confirmed===true
        if(blocked)throw Error('FICTION PRIVATE')
        mode=payload.mode==='both'?(rights.read&&rights.write?'both':rights.read?'read':rights.write?'write':'restricted'):
          payload.mode==='demo'||rights[payload.mode]?payload.mode:'restricted'
        return status()
      }
      if(credential!==undefined)throw Error('Unexpected field')
      if(action==='sbExample')return {...project,id:'sb-example'}
      if(action==='sbStatus')return status()
      if(action==='sbDisconnect'){mode='off';return status()}
      if(action==='sbPrepareSearch')return {ref:'search',account,mode,query:payload.query}
      if(action==='sbSearch')return [{id:'s',title:'Fictif',body:'<script>Texte</script>'}]
      if(action==='sbPrepareBatch')return {ref:'batch',account,mode,entries,private:true}
      if(action==='sbCommitBatch')return outcome
      if(action==='sbDiscard')return true
      throw Error('Unexpected request')
    }
  })
  t.after(()=>{assert.deepEqual(project,initial);assert.doesNotMatch(JSON.stringify(calls),/FICTION|os_[0-9a-f]{48}/)})
  runInContext(script,ctx)
  const {sbAct:act,sbClosed:close,sbMission:mission,sbCard:card}=runInContext('({sbAct,sbClosed,sbMission,sbCard})',ctx)
  const checkbox=(id,value=true)=>{
    const target=els['#'+id]
    target.checked=value
    events.change({target})
  }
  const access=value=>{
    const target={name:'sbAccess',value}
    els['[name=sbAccess]:checked']=[target]
    events.change({target})
  }
  const fill=(value='os_'+'0'.repeat(48))=>{
    const target=els['#sbCredential']
    target.value=value
    events.input({target})
    return target
  }
  const pick=(name,values)=>{
    els['[name='+name+']:checked']=values.map(value=>({value:String(value)}))
    events.change({target:{name}})
  }
  const batch=async()=>{
    await act('sbBatch')
    pick('sbGroup',['notes','private','decisions','creations'])
    await act('sbPrepareBatch')
  }
  return {act,close,card,mission,view,calls,checkbox,access,fill,pick,batch,events,get:q=>els[q],verified:()=>checked}
}

for(const lang of ['fr','en','nl']){
  test('Clé Oscar · '+lang+' · aucun champ réel sans service vérifié, aucune saisie en démo',async t=>{
    const {act,calls,view}=screen(t,{lang,personal:false})
    assert.equal(calls.length,0)
    await act('sbOpen')
    assert.match(view(),/pas encore vérifié|not verified|niet geverifieerd/)
    await act('sbKey')
    assert.doesNotMatch(view(),/type="password"|sbCheckKey/)
    await act('sbCheckKey')
    await act('sbConnect','write')
    assert.deepEqual(calls.map(c=>c.action),['sbStatus'])
  })
}

test('Clé Oscar · carte native, connexion sans projet, droits et aucun transfert',async t=>{
  for(const access of ['read','write']){
    const f=screen(t,{native:true,noProject:true})
    assert.match(f.card(),/data-do="sbLandingKey"[^>]*>Connecter Second Brain/)
    assert.equal(f.calls.length,0)
    await f.act('sbLandingKey')
    assert.match(f.view(),/^Connecter Second Brain/)
    assert.match(f.view(),/Clé d’accès Oscar fournie par Second Brain/)
    assert.match(f.view(),/Connexion HTTPS par clé Oscar/)
    assert.match(f.view(),/MCP et OAuth sont désactivés/)
    assert.match(f.view(),/data-do="oauthOpen"/)
    assert.ok(f.view().includes('https://second-brain.yconlab.net'))
    assert.match(f.view(),/type="password" autocomplete="off"/)
    assert.doesNotMatch(f.view(),/<form/)
    f.access(access)
    const target=f.fill()
    f.checkbox('sbKeyConsent')
    await f.act('sbCheckKey')
    assert.equal(target.value,'')
    assert.match(f.view(),/Ouvre un projet/)
    assert.match(f.view(),/Lecture · autorisée.*Écriture · autorisée/)
    assert.match(f.view(),/Droits annoncés par le service/)
    assert.ok(f.view().includes(access==='read'?'Dans Oscar · lecture seule':'Dans Oscar · ajout sur confirmation'))
    assert.doesNotMatch(f.view(),/sbBatch|sbRead|sbWrite|sbCredential/)
    for(const action of ['sbBatch','sbPrepareBatch','sbRead','sbPrepareSearch','sbWrite','sbCommitRead'])await f.act(action)
    assert.deepEqual(f.calls.map(c=>c.action),['sbExample','sbStatus','sbConnect'])
    assert.deepEqual(f.calls.at(-1).data,{id:'sb-example',mode:access,confirmed:true})
  }
  const standalone=screen(t,{personal:true,native:true,simulation:true,noProject:true})
  await standalone.act('sbLandingKey')
  assert.doesNotMatch(standalone.view(),/type="password"/)
  await standalone.act('sbConnect','demo')
  assert.equal(standalone.view().match(/<legend>/g).length,3)
  assert.doesNotMatch(standalone.view(),/token|password/)
})

test('Clé Oscar · fermer après vérification conserve la session pour un projet, transport en mémoire',async t=>{
  const requests=[]
  const connector=oscarConnector({fetchImpl:async(_url,{body})=>{
    const data=JSON.parse(body)
    requests.push(data.action)
    const value=data.action==='connect'?{can_read:true,can_write:true}:{
      id:'fictif',duplicate:false,title:data.title,stored_at:'2026-01-01T10:00:00Z'}
    return Response.json({ok:true,assistant:'Oscar',...value})
  }})
  const brain=secondBrain({connector,simulateBatch:true})
  const sample=exampleProject(brain)
  t.after(()=>sample.close())
  const host=(a,d,p)=>sample.handles(a,d)?sample.handle(a,d):brain.handle(a,d,p,()=>p)
  const home=screen(t,{host,native:true,noProject:true})
  await home.act('sbLandingKey')
  home.access('write')
  home.fill()
  home.checkbox('sbKeyConsent')
  await home.act('sbCheckKey')
  home.close()
  assert.deepEqual(home.calls.map(c=>c.action),['sbExample','sbStatus','sbConnect'])
  const f=screen(t,{host,native:true})
  await f.act('sbLandingKey')
  assert.match(f.view(),/sbBatch/)
  await f.act('sbBatch')
  f.pick('sbGroup',['project'])
  await f.act('sbPrepareBatch')
  assert.match(f.view(),/consommation possible de tokens/)
  assert.doesNotMatch(f.view(),/identifiant technique/)
  f.pick('sbItem',[0])
  f.checkbox('sbConfirm')
  assert.deepEqual(requests,['connect'])
  await f.act('sbCommitBatch')
  assert.match(f.view(),/Envoi terminé/)
  assert.deepEqual(requests,['connect','connect','remember'])
})

test('Clé Oscar · format refusé localement, clé vérifiée mais sans droits',async t=>{
  const f=screen(t,{native:true,rights:{read:false,write:false}})
  await f.act('sbLandingKey')
  f.access('read')
  const target=f.fill('FICTION')
  f.checkbox('sbKeyConsent')
  await f.act('sbCheckKey')
  assert.equal(target.value,'')
  assert.match(f.view(),/48 caractères hexadécimaux/)
  assert.equal(f.calls.length,1)
  f.access('read')
  f.fill()
  f.checkbox('sbKeyConsent')
  await f.act('sbCheckKey')
  assert.match(f.view(),/Lecture · refusée.*Écriture · refusée/)
  assert.match(f.view(),/sbRecheck/)
  assert.doesNotMatch(f.view(),/sbRead|sbBatch/)
  await f.act('sbRead')
  await f.act('sbBatch')
  assert.equal(f.calls.length,2)
})

test('Clé Oscar · choix explicite et consentement, effacement à la soumission et à la fermeture',async t=>{
  const f=screen(t)
  await f.act('sbOpen')
  assert.doesNotMatch(f.view(),/type="password"/)
  await f.act('sbKey')
  assert.match(f.view(),/type="password" autocomplete="off"/)
  assert.equal(f.view().match(/name="sbAccess"/g).length,2)
  assert.doesNotMatch(f.view(),/ checked/)
  const input=f.fill()
  f.checkbox('sbKeyConsent')
  await f.act('sbCheckKey')
  f.access('write')
  await f.act('sbCheckKey')
  assert.deepEqual(f.calls.map(c=>c.action),['sbStatus'])
  f.checkbox('sbKeyConsent')
  const pending=f.act('sbCheckKey')
  assert.equal(input.value,'')
  await pending
  assert.equal(f.verified(),true)
  assert.deepEqual(f.calls.at(-1),{action:'sbConnect',data:{mode:'write',id:'fixture',confirmed:true}})
  assert.match(f.view(),/Cette clé détermine le cerveau utilisé/)
  assert.doesNotMatch(f.view(),/FICTION|sbCredential/)
  await f.act('sbDisconnect')
  await f.act('sbKey')
  const field=f.fill()
  f.close()
  assert.equal(field.value,'')
})

test('Clé Oscar · une erreur de connexion reste générique et ne propose aucune reprise automatique',async t=>{
  const f=screen(t,{blocked:true})
  await f.act('sbOpen')
  await f.act('sbKey')
  f.access('read')
  const field=f.fill()
  f.checkbox('sbKeyConsent')
  await f.act('sbCheckKey')
  await f.act('sbCheckKey')
  assert.equal(field.value,'')
  assert.doesNotMatch(f.view(),/FICTION|PRIVATE|sbCredential/)
  assert.match(f.view(),/Déconnecte-toi/)
  assert.deepEqual(f.calls.map(c=>c.action),['sbStatus','sbConnect'])
})

test('Clé Oscar · mission en lecture sans recherche, partage ni plan implicite',async t=>{
  const f=screen(t)
  f.mission()
  await f.act('sbMission')
  await f.act('sbKey')
  assert.doesNotMatch(f.view(),/value="write"/)
  f.access('read')
  f.fill()
  f.checkbox('sbKeyConsent')
  await f.act('sbCheckKey')
  assert.match(f.view(),/sbRead/)
  await f.act('sbRead')
  assert.match(f.view(),/sbPrepareSearch/)
  assert.doesNotMatch(f.view(),/sbBatch|sbWrite/)
  await f.act('sbBatch')
  await f.act('sbPrepareBatch')
  assert.deepEqual(f.calls.map(c=>c.action),['sbStatus','sbConnect'])
  f.get('#sbQuery').value='Studio'
  await f.act('sbPrepareSearch')
  assert.match(f.view(),/2 tokens par recherche/)
  assert.equal(f.calls.at(-1).action,'sbPrepareSearch')
  await f.act('sbSearch')
  assert.match(f.view(),/Lecture seule/)
  assert.match(f.view(),/&lt;script&gt;Texte/)
  assert.doesNotMatch(f.view(),/<script>|sbMemory|sbPrepareLookup|sbCommitRead/)
  for(const action of ['sbPrepareLookup','sbPrepareRead','sbCommitRead','sbSearch'])await f.act(action)
  assert.deepEqual(f.calls.map(c=>c.action),['sbStatus','sbConnect','sbPrepareSearch','sbSearch'])
})

test('Clé Oscar · sélection article par article et confirmation remise à zéro après modification',async t=>{
  const f=screen(t,{mode:'write',rights:{write:true,read:false}})
  await f.act('sbOpen')
  assert.doesNotMatch(f.view(),/sbWrite/)
  await f.act('sbWrite')
  assert.doesNotMatch(f.view(),/sbPrepareWrite/)
  await f.act('sbBatch')
  for(const label of ['Connaissances','Décisions des IA','Créations textuelles','Exclus'])assert.ok(f.view().includes(label))
  assert.equal(f.view().match(/name="sbGroup"/g).length,7)
  await f.batch()
  assert.match(f.view(),/1 token par nouvel ajout/)
  assert.doesNotMatch(f.view(),/ checked|<studio>/)
  assert.match(f.view(),/&lt;studio&gt;/)
  assert.equal(f.view().match(/name="sbItem"/g).length,4)
  f.checkbox('sbConfirm')
  await f.act('sbCommitBatch')
  f.pick('sbItem',[0,1])
  f.checkbox('sbConfirm')
  await f.act('sbCommitBatch')
  f.checkbox('sbPrivate')
  f.pick('sbItem',[0,3])
  assert.equal(f.get('#sbPrivate').checked,false)
  assert.equal(f.get('#sbPrivate').disabled,true)
  assert.equal(f.get('#sbConfirm').checked,false)
  await f.act('sbCommitBatch')
  assert.deepEqual(f.calls.map(c=>c.action),['sbStatus','sbPrepareBatch'])
  f.checkbox('sbConfirm')
  await Promise.all([f.act('sbCommitBatch'),f.act('sbCommitBatch')])
  assert.deepEqual(f.calls.at(-1),{action:'sbCommitBatch',data:{
    id:'fixture',ref:'batch',indices:[0,3],confirmed:true,privateConfirmed:false}})
  assert.equal(f.calls.length,3)
  assert.match(f.view(),/Envoi terminé/)
  assert.match(f.view(),/Dont doublons · 1/)
})

test('Clé Oscar · refus de permission, puis reçu partiel sans nouvel envoi',async t=>{
  const blocked=screen(t,{mode:'write',rights:{write:false,read:true}})
  await blocked.act('sbOpen')
  assert.doesNotMatch(blocked.view(),/sbBatch|sbWrite/)
  await blocked.act('sbBatch')
  await blocked.act('sbPrepareBatch')
  assert.equal(blocked.calls.length,1)
  const f=screen(t,{mode:'write',outcome:{...receipt,sent:1,remaining:1,stopped:true,uncertain:true}})
  await f.act('sbOpen')
  await f.batch()
  f.pick('sbItem',[1,2])
  f.checkbox('sbPrivate')
  f.checkbox('sbConfirm')
  await f.act('sbCommitBatch')
  await f.act('sbCommitBatch')
  assert.equal(f.calls.at(-1).data.privateConfirmed,true)
  assert.deepEqual(f.calls.at(-1).data.indices,[1,2])
  assert.match(f.view(),/Envoi interrompu/)
  assert.match(f.view(),/1 \/ 2/)
  assert.match(f.view(),/dernier ajout reste à vérifier/)
  assert.match(f.view(),/Aucun nouvel essai automatique/)
  assert.match(f.view(),/sbDisconnect/)
  assert.equal(f.calls.length,3)
})

test('Connecter Second Brain reste accessible après la démo, sans autoriser son contenu',async t=>{
  const requests=[]
  const connector=oscarConnector({fetchImpl:async(_url,{body})=>{
    requests.push(JSON.parse(body).action)
    return Response.json({ok:true,assistant:'Oscar IA',can_read:true,can_write:true})
  }})
  const brain=secondBrain({connector,simulateBatch:true})
  const sample=exampleProject(brain)
  t.after(()=>sample.close())
  const host=(a,d,p)=>sample.handles(a,d)?sample.handle(a,d):brain.handle(a,d,p,()=>p)
  const f=screen(t,{host,native:true,demoProject:true})
  await f.act('sbLandingKey')
  assert.match(f.view(),/Clé d’accès Oscar fournie par Second Brain/)
  assert.equal(f.calls[1].data.id,'sb-example')
  f.access('write')
  f.fill()
  f.checkbox('sbKeyConsent')
  await f.act('sbCheckKey')
  assert.match(f.view(),/Ouvre un projet/)
  assert.doesNotMatch(f.view(),/sbBatch|sbRead|sbWrite|sbCredential/)
  await f.act('sbBatch')
  await f.act('sbPrepareBatch')
  assert.deepEqual(f.calls.map(c=>c.action),['sbExample','sbStatus','sbConnect'])
  assert.deepEqual(requests,['connect'])
})

for (const [lang,free,paid,example] of [
  ['fr','Oscar IA est gratuit','service payant et facultatif','Exemple fictif'],
  ['en','Oscar IA is free','paid, optional service','Fictional example'],
  ['nl','Oscar IA is gratis','optionele betaalde dienst','Fictief voorbeeld']
]) test('Second Brain · '+lang+' · offer, site and key together, no sensitive parameters or initial access',async t=>{
  const f=screen(t,{lang,native:true,noProject:true})
  await f.act('sbLandingKey')
  const markup=f.view()
  for(const copy of [free,paid,example,'class="sbArtwork"','data-do="sbSite"','https://second-brain.yconlab.net','type="password" autocomplete="off"','id="sbKeyConsent"'])assert.ok(markup.includes(copy),copy)
  assert.equal(markup.split('id="sbCredential"').length,2)
  assert.doesNotMatch(markup,/checked|os_[a-f0-9]{48}|€|[$][0-9]/i)
  f.fill()
  await f.act('sbSite')
  assert.deepEqual(f.calls.map(x=>x.action),['sbExample','sbStatus','helpLink'])
  assert.deepEqual(f.calls.at(-1).data,{id:'second-brain'})
  await f.act('sbCheckKey')
  assert.equal(f.calls.length,3)
  f.close()
  assert.equal(f.get('#sbCredential').value,'')
})
test('Second Brain · connected session retains the public information and never shows the key',async t=>{
  const f=screen(t,{native:true,mode:'read'})
  await f.act('sbLandingKey')
  assert.match(f.view(),/sbPricing/)
  assert.match(f.view(),/data-do="sbSite"/)
  assert.match(f.view(),/data-do="sbDisconnect"/)
  assert.doesNotMatch(f.view(),/sbCredential|os_[a-f0-9]{48}/i)
  assert.deepEqual(f.calls.map(x=>x.action),['sbStatus'])
})

for(const [read,write] of [[true,true],[true,false],[false,true],[false,false]]){
  test('Panneau · deux cases et permissions renvoyées '+read+'/'+write,async t=>{
    const f=screen(t,{native:true,rights:{read,write}})
    await f.act('sbLandingKey')
    assert.match(f.view(),/Choisis un ou deux accès/)
    assert.equal(f.view().match(/type="checkbox" autocomplete="off" name="sbAccess"/g).length,2)
    assert.doesNotMatch(f.view(),/ checked|type="radio"/)
    f.fill()
    f.access('read')
    f.checkbox('sbKeyConsent')
    f.pick('sbAccess',['read','write'])
    assert.equal(f.get('#sbKeyConsent').checked,false)
    await f.act('sbCheckKey')
    assert.equal(f.calls.length,1)
    f.checkbox('sbKeyConsent')
    await f.act('sbCheckKey')
    assert.deepEqual(f.calls.at(-1),{action:'sbConnect',data:{mode:'both',id:'fixture',confirmed:true}})
    assert.equal(f.view().includes('data-do="sbRead"'),read)
    assert.equal(f.view().includes('data-do="sbBatch"'),write)
    if(!read)await f.act('sbRead')
    if(!write)await f.act('sbBatch')
    assert.equal(f.calls.length,2)
  })
}

test('Parcours complet · recherche puis ajout sans reconnexion ni accord implicite',async t=>{
  const traffic=[]
  const connector=oscarConnector({fetchImpl:async(_url,{body})=>{
    const data=JSON.parse(body)
    traffic.push(data.action)
    const result=data.action==='connect'?{can_read:true,can_write:true}:
      data.action==='search'?{results:[{title:'Palette',content:'Fictif'}]}:
      {id:'item',title:data.title,duplicate:false,stored_at:'2026-01-01T10:00:00Z'}
    return Response.json({ok:true,assistant:'Oscar IA',...result})
  }})
  t.after(()=>connector.disconnect())
  const host=(a,d,p)=>connector.handle(a,d,p,()=>p)
  const f=screen(t,{native:true,host})
  await f.act('sbLandingKey')
  f.pick('sbAccess',['read','write'])
  f.fill()
  f.checkbox('sbKeyConsent')
  await f.act('sbCheckKey')
  assert.match(f.view(),/recherche et ajout sur confirmation/)
  await f.act('sbRead')
  f.get('#sbQuery').value='Illustration'
  await f.act('sbPrepareSearch')
  assert.deepEqual(traffic,['connect'])
  await f.act('sbSearch')
  assert.match(f.view(),/Fictif/)
  await f.act('sbBack')
  assert.match(f.view(),/data-do="sbBatch"/)
  await f.act('sbBatch')
  f.pick('sbGroup',['project'])
  await f.act('sbPrepareBatch')
  f.pick('sbItem',[0])
  await f.act('sbCommitBatch')
  assert.deepEqual(traffic,['connect','connect','search'])
  f.checkbox('sbConfirm')
  await f.act('sbCommitBatch')
  assert.match(f.view(),/Envoi terminé/)
  await f.act('sbBack')
  assert.match(f.view(),/data-do="sbRead"/)
  assert.equal(f.calls.filter(c=>c.action==='sbConnect').length,1)
  assert.deepEqual(traffic,['connect','connect','search','connect','remember'])
})

for(const lang of ['fr','en','nl']){
  test('Diagnostic '+lang+' · un seul accord, valeurs distinctes et retour sans clé',async t=>{
    let done
    const host=async(a,d)=>{
      if(a==='sbStatus')return {mode:'off',personal:true}
      if(a!=='sbDiagnose'||!d.confirmed||!d.credential)throw Error('interdit')
      return new Promise(resolve=>{done=resolve})
    }
    const f=screen(t,{host,native:true,lang})
    await f.act('sbLandingKey')
    assert.match(f.view(),/data-do="sbDiagnostic"/)
    const old=f.fill()
    await f.act('sbDiagnostic')
    assert.equal(old.value,'')
    assert.doesNotMatch(f.view(),/sbCheckKey|sbConnect|name="sbAccess"/)
    const key=f.get('#sbProbeKey')
    f.checkbox('sbProbeConsent')
    key.value='os_'+'0'.repeat(48)
    f.events.input({target:key})
    assert.equal(f.get('#sbProbeConsent').checked,false)
    await f.act('sbRunProbe')
    assert.equal(f.calls.length,1)
    f.checkbox('sbProbeConsent')
    const first=f.act('sbRunProbe')
    assert.equal(key.value,'')
    await f.act('sbRunProbe')
    assert.deepEqual(f.calls.slice(1),[{action:'sbDiagnose',data:{confirmed:true}}])
    done({checkedAt:1800000000000,httpStatus:200,wire:{can_read:false,can_write:false},
      decoded:{read:false,write:false},extra:'FICTION_PRIVATE'})
    await first
    assert.match(f.view(),/connect · HTTP 200/)
    assert.match(f.view(),/can_read = false · can_write = false/)
    assert.match(f.view(),/<code>read = false · write = false/)
    assert.match(f.view(),/deux refus|two denials|weigert beide/)
    assert.doesNotMatch(f.view(),/sbBatch|sbRead|sbCredential|FICTION_PRIVATE|os_[0-9a-f]{48}/)
    await f.act('sbKey')
    assert.equal(f.get('#sbCredential').value,'')
    assert.equal(f.get('#sbKeyConsent').checked,false)
    assert.equal(f.calls.length,2)
  })
}
test('Diagnostic · incohérence, refus et données inattendues ne donnent aucun accès',async t=>{
  for(const [response,label] of [
    [{httpStatus:403,issue:'forbidden'},/HTTP 403/],
    [{httpStatus:200,issue:'protocol'},/HTTP 200.*non conforme/],
    [{httpStatus:200,wire:{can_read:true,can_write:false},decoded:{read:false,write:false}},/divergent/],
    [{httpStatus:200,wire:{can_read:'FICTION_PRIVATE',can_write:false},decoded:{read:true,write:false}},/non conforme/],
    [{httpStatus:200,wire:{can_read:true,can_write:true},decoded:{read:true,write:true}},/n’active aucun accès/]
  ]){
    const host=async a=>a==='sbStatus'?{mode:'off',personal:true}:{...response,checkedAt:1800000000000}
    const f=screen(t,{host,native:true})
    await f.act('sbLandingKey')
    await f.act('sbDiagnostic')
    f.get('#sbProbeKey').value='os_'+'0'.repeat(48)
    f.checkbox('sbProbeConsent')
    await f.act('sbRunProbe')
    assert.match(f.view(),label)
    assert.doesNotMatch(f.view(),/FICTION_PRIVATE|sbBatch|sbRead|sbCredential/)
  }
})
test('Contrôle ponctuel · consentement séparé, effacement et refus du double clic',async t=>{
  let finish
  const host=async(a,d)=>{
    if(a==='sbStatus')return {mode:'off',personal:true}
    if(a!=='sbCheckReadOnly'||!d.confirmed||!d.credential)throw Error('interdit')
    return new Promise(resolve=>{finish=resolve})
  }
  const f=screen(t,{host,native:true})
  await f.act('sbLandingKey')
  assert.match(f.view(),/data-do="sbProbe"/)
  const previous=f.fill()
  await f.act('sbProbe')
  assert.equal(previous.value,'')
  assert.doesNotMatch(f.view(),/sbCheckKey|sbConnect/)
  const key=f.get('#sbProbeKey')
  assert.equal(key.value,'')
  f.checkbox('sbProbeConsent')
  await f.act('sbRunProbe')
  key.value='os_'+'0'.repeat(48)
  f.events.input({target:key})
  await f.act('sbRunProbe')
  assert.equal(f.calls.length,1)
  assert.equal(f.get('#sbProbeConsent').checked,false)
  f.checkbox('sbProbeConsent')
  const first=f.act('sbRunProbe')
  assert.equal(key.value,'')
  await f.act('sbRunProbe')
  assert.deepEqual(f.calls.slice(1),[{action:'sbCheckReadOnly',data:{confirmed:true}}])
  finish({accepted:true,read:true,write:false})
  await first
  assert.match(f.view(),/Lecture autorisée, écriture refusée selon le service/)
  assert.doesNotMatch(f.view(),/sbBatch|sbRead|sbCredential/)
  f.close()
  assert.equal(f.calls.length,2)
})

for(const [code,label] of [['unauthorized','HTTP 401'],['forbidden','HTTP 403'],['protocol','non conforme'],['unavailable','indisponible']]){
  test('Panneau · '+code+' est différent de deux droits refusés',async t=>{
    const host=async a=>a==='sbStatus'?{mode:'off',personal:true}:{sbFailure:code}
    const f=screen(t,{host,native:true})
    await f.act('sbLandingKey')
    f.pick('sbAccess',['read','write'])
    const input=f.fill()
    f.checkbox('sbKeyConsent')
    await f.act('sbCheckKey')
    assert.equal(input.value,'')
    assert.ok(f.view().includes(label))
    assert.doesNotMatch(f.view(),/Lecture · refusée|Écriture · refusée|can_write|sbBatch|sbRead/)
    await f.act('sbRecheck')
    assert.equal(f.get('#sbCredential').value,'')
    assert.equal(f.get('#sbKeyConsent').checked,false)
    await f.act('sbCheckKey')
    assert.deepEqual(f.calls.map(x=>x.action),['sbStatus','sbConnect'])
  })
}
test('Panneau · preuve minimale et nouvelle saisie sans réutiliser un refus',async t=>{
  let reply={ok:true,assistant:'Oscar',can_read:false,can_write:false}
  const actions=[]
  const connector=oscarConnector({fetchImpl:async(_url,{body})=>{
    actions.push(JSON.parse(body).action)
    return Response.json(reply)
  }})
  t.after(()=>connector.disconnect())
  const host=(a,d,p)=>connector.handle(a,d,p,()=>p)
  const f=screen(t,{native:true,host})
  await f.act('sbLandingKey')
  const verify=async()=>{
    f.pick('sbAccess',['read','write'])
    f.fill()
    f.checkbox('sbKeyConsent')
    await f.act('sbCheckKey')
  }
  await verify()
  assert.match(f.view(),/HTTP 200.*can_read = false · can_write = false/)
  assert.match(f.view(),/Aucune session ouverte/)
  assert.doesNotMatch(f.view(),/propriétaire|sbDisconnect|sbBatch|sbRead/)
  await f.act('sbRecheck')
  assert.equal(f.get('#sbCredential').value,'')
  assert.deepEqual(actions,['connect'])
  reply={...reply,can_read:true,can_write:true}
  await verify()
  assert.match(f.view(),/HTTP 200.*can_read = true · can_write = true/)
  assert.match(f.view(),/sbBatch/)
  assert.match(f.view(),/sbRead/)
  assert.deepEqual(actions,['connect','connect'])
})

test('Aperçu local · une note privée seule ne produit ni faux refus de droits ni envoi',async t=>{
  const f=screen(t,{notes:[{shared:false,title:'Privé',body:'Ne pas montrer'}],host:async action=>{
    if(action==='sbStatus')return {personal:true,homeOnly:false,mode:'both',account,rights:{read:true,write:true},read:true,write:true}
    if(action==='sbPrepareBatch')throw Error('Erreur locale masquée')
    throw Error('Appel inattendu')
  }})
  await f.act('sbOpen')
  await f.act('sbBatch')
  assert.match(f.view(),/privées par défaut/)
  f.pick('sbGroup',['notes'])
  await f.act('sbPrepareBatch')
  assert.match(f.view(),/Aucune note partagée/)
  assert.match(f.view(),/Rien n’a été envoyé/)
  assert.doesNotMatch(f.view(),/Déconnecte-toi|Ne pas montrer|Erreur locale masquée|sbCommitBatch/)
  await f.act('sbBatch')
  assert.match(f.view(),/sbPrepareBatch/)
  assert.deepEqual(f.calls.map(c=>c.action),['sbStatus','sbPrepareBatch'])
})
