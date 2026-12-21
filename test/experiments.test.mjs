import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {experiments} from '../simulation.mjs'
import {groups,projectEntries} from '../second-brain-export.mjs'

const id='sb-example'
function fixture(t){
  const network=t.mock.method(globalThis,'fetch',()=>assert.fail('Pas de réseau'))
  let scans=0
  const lab=experiments({standalone:true,inventory:async()=>{
    scans++
    return {platform:'linux',gencode:{found:true,wrapper:true},muse:{found:false}}
  }})
  t.after(()=>{lab.close();assert.equal(network.mock.callCount(),0)})
  return {...lab,scans:()=>scans}
}

test('Essai autonome · refus du serveur réel, des comptes et des projets locaux',async t=>{
  const {handles,handle,scans}=fixture(t)
  const init=await handle('init')
  assert.equal(init.simulation,true)
  assert.deepEqual(init.projects,[])
  assert.deepEqual(await handle('providers'),[])
  assert.equal((await handle('oauthStatus')).enabled,false)
  assert.equal((await handle('sbStatus',{id})).mode,'off')
  for(const [a,d] of [
    ['oauthDiscover',{confirmed:true}],['sbConnect',{id,mode:'demo',key:'fictive'}],
    ['sbConnect',{id,mode:'read'}],['sbConnect',{id,mode:'write'}],['sbStatus',{id:'elsewhere'}],
    ['sbPrepareBatch',{id,selection:groups}],['cliInspect',{localOnly:true,path:'user'}],
    ['gsInspect',{localOnly:true,env:{}}],['authorizeAgent',{id:'claude'}],['get',{id}],
    ...['cliConnect','cliLogin','cliRun','installVibe','run','pilotPlan','keyStatus','key','folder','download','helpLink'].map(a=>[a,{}])
  ]){
    assert.equal(handles(a,d),true)
    await assert.rejects(handle(a,d),a)
  }
  assert.equal(scans(),0)
  assert.equal((await handle('cliInspect',{localOnly:true})).platform,'linux')
  assert.equal(scans(),1)
})

test('Lot Second Brain · autorisation privée, lot figé, dédoublonnage et déconnexion',async t=>{
  const {handle}=fixture(t)
  const open=()=>handle('sbConnect',{id,mode:'demo'})
  const prepare=()=>handle('sbPrepareBatch',{id,selection:groups})
  const commit=(draft,extra={})=>handle('sbCommitBatch',{id,ref:draft.ref,confirmed:true,privateConfirmed:true,...extra})
  await open()
  for(const selection of [[],['logs'],['project','project']])await assert.rejects(handle('sbPrepareBatch',{id,selection}))
  await assert.rejects(commit(await prepare(),{privateConfirmed:false}))
  await assert.rejects(commit(await prepare(),{confirmed:false}))
  await assert.rejects(commit(await prepare(),{entries:[]}))
  const draft=await prepare()
  assert.equal(draft.private,true)
  assert.deepEqual(new Set(draft.entries.map(e=>e.group)),new Set(groups))
  assert.match(draft.entries.find(e=>e.group==='decisions').body,/Conserver le contraste/)
  draft.entries.length=0
  assert.deepEqual(await commit(draft),{simulated:8,automatic:false})
  await assert.rejects(commit(draft))
  await assert.rejects(prepare(),/déjà/)
  await handle('sbDisconnect',{id})
  await open()
  const pending=await prepare()
  await handle('sbDisconnect',{id})
  await open()
  await assert.rejects(commit(pending))
})

test('Lot Second Brain · projection stricte et refus de données sensibles fictives',async t=>{
  const {handle}=fixture(t)
  const project=await handle('sbExample')
  project.root='exclu'
  project.settings={account:'exclu'}
  project.sessions[0].events.push({type:'technical',message:'exclu'})
  project.sessions[0].files[0].path='exclu\\texte.txt'
  assert.doesNotMatch(JSON.stringify(projectEntries(project,groups)),/exclu/)
  project.sessions[0].status='blocked'
  assert.throws(()=>projectEntries(project,['creations']))
  for(const text of ['password=exemple','Bearer exemple','/Users/fiction/exemple','https://fictif@exemple.invalid']){
    project.notes[0].body=text
    assert.throws(()=>projectEntries(project,['private']),/bloqué/)
    assert.equal(projectEntries(project,['notes']).length,1)
  }
})

// Render all scripts in the same order as the local page. The fake DOM and
// JSON bridge do not start a browser, a server, a detector or an AI client.
test('Accueil réel dans un DOM fictif · CLI et lot Second Brain de bout en bout',async t=>{
  const {handle,scans}=fixture(t)
  const calls=[],els={},listeners={}
  const node=()=>({append(){},contains:()=>false,addEventListener(){},showModal(){this.open=true},close(){this.open=false}})
  for(const key of ['#modal','#toast','#view','#side','#top'])els[key]=node()
  const document={documentElement:{},body:node(),querySelector:q=>els[q]||null,
    querySelectorAll:q=>els[q]||[],addEventListener(k,f){(listeners[k]??=[]).push(f)}}
  const ctx=createContext({document,location:{hash:''},navigator:{language:'fr'},structuredClone,
    setTimeout,clearTimeout,MutationObserver:class {observe(){}},addEventListener(){},
    sessionStorage:{getItem:()=>null},fetch:async(url,{body})=>{
      assert.equal(url,'/rpc')
      const {action,payload}=JSON.parse(body)
      calls.push(action)
      const value=await handle(action,payload)
      return {ok:true,json:async()=>({value})}
    }})
  ctx.window=ctx
  const read=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
  for(const [,file] of read('index.html').matchAll(/<script defer src="([^"]+)"/g))runInContext(read(file),ctx,{filename:file})
  await new Promise(resolve=>setImmediate(resolve))
  const act=runInContext('act',ctx),modal=()=>els['#modal'].innerHTML
  assert.match(els['#view'].innerHTML,/Connexion CLI/)
  assert.match(els['#view'].innerHTML,/Muse · Meta/)
  assert.match(els['#view'].innerHTML,/Genspark/)
  assert.equal(scans(),0)
  await act('cliOpen')
  await act('cliInspect')
  assert.match(modal(),/Lanceur seul/)
  assert.equal(scans(),1)
  await act('close')
  await act('sbOpen')
  assert.match(modal(),/Brancher votre Second Brain/)
  await act('sbKey')
  assert.doesNotMatch(modal(),/<input/)
  await act('sbConnect','demo')
  assert.equal(modal().match(/name="sbGroup"/g)?.length,7)
  assert.doesNotMatch(modal(),/ checked/)
  els['[name=sbGroup]:checked']=groups.map(value=>({value}))
  await act('sbPrepareBatch')
  assert.match(modal(),/Carton de fin/)
  assert.match(modal(),/sbCommitBatch.*disabled/)
  els['#sbConfirm']={checked:true}
  await act('sbCommitBatch')
  assert.ok(!calls.includes('sbCommitBatch'))
  els['#sbPrivate']={checked:true}
  await act('sbCommitBatch')
  assert.match(modal(),/8 élément.*Aucun transfert automatique/)
  assert.equal(calls.filter(c=>c==='sbCommitBatch').length,1)
  assert.ok(!calls.some(c=>['keyStatus','run','get','oauthDiscover'].includes(c)))
})
