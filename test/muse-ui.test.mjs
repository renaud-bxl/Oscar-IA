import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {museLab} from '../muse.mjs'

const source=readFileSync(new URL('../public/muse.js',import.meta.url),'utf8')
const escape=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;')
  .replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')

// Exercise the real renderer and in-memory host with a minimal, isolated DOM.
// No native bridge, user profile, project, microphone, capture or browser.
async function screen(t,language='fr',modify=r=>r){
  const lab=museLab(),calls=[],events={},dialog={open:false}
  let html='',els={},network=0
  t.mock.method(globalThis,'fetch',()=>{network++;throw Error('Réseau interdit')})
  t.after(()=>{lab.close();assert.equal(network,0)})
  const ctx=createContext({
    dialog,document:{addEventListener:(name,fn)=>events[name]=fn},
    btn:(action,title,i,c,value='',attr='')=>
      '<button data-do="'+action+'" data-val="'+value+'" '+attr+'>'+title+'</button>',
    icon:()=>'',e:escape,L:(fr,en,nl)=>({fr,en,nl})[language],locale:()=>language,
    $:key=>els[key],all:key=>els[key]||[],
    modal:(_title,body,foot)=>{
      html=body+foot
      dialog.open=true
      els={}
      if(html.includes('id="muContent"')){
        for(const id of ['muContent','muCost'])els['#'+id]={id,checked:false}
        els['[data-do=museCommit]']={disabled:/data-do="museCommit"[^>]* disabled/.test(html)}
      }
    },
    rpc:async(action,payload)=>{
      const data=structuredClone(payload)
      calls.push({action,data})
      return modify(await lab.handle(action,data),action)
    }
  })
  runInContext(source,ctx)
  const {museAct:act,museClosed:close}=runInContext('({museAct,museClosed})',ctx)
  assert.equal(calls.length,0)
  await act('museOpen')
  assert.deepEqual(calls,[{action:'museOpen',data:{simulation:true}}])
  assert.equal(html.match(/data-do="museMode"/g).length,7)
  const fill=fields=>{for(const [id,value] of Object.entries(fields))els['#mu'+id]={value}}
  function tick(id,checked=true){
    const target=els['#mu'+id]
    target.checked=checked
    events.change({target})
    return els['[data-do=museCommit]'].disabled
  }
  async function confirm(){
    assert.ok(els['[data-do=museCommit]'].disabled)
    assert.doesNotMatch(html,/type="checkbox"[^>]* checked/)
    const start=calls.length
    await act('museCommit')
    assert.equal(tick('Content'),true)
    await act('museCommit')
    tick('Content',false)
    assert.equal(tick('Cost'),true)
    await act('museCommit')
    assert.equal(calls.length,start)
    assert.equal(tick('Content'),false)
    await Promise.all([act('museCommit'),act('museCommit')])
    assert.equal(calls.length,start+1)
    const {action,data}=calls.at(-1)
    assert.equal(action,'museCommit')
    assert.equal(data.confirmedContent,true)
    assert.equal(data.confirmedCost,true)
    return data
  }
  return {act,close,calls,fill,confirm,html:()=>html,choose:id=>{els['[name=muTurn]:checked']=[{value:id}]}}
}

for(const language of ['fr','en','nl']){
  test('Muse UI · '+language+' · facturation vocale distincte et consentements séparés',async t=>{
    const {act,confirm,html}=await screen(t,language)
    await act('museMode','realtime')
    await act('musePreview')
    assert.match(html(),/Session seule|Session only|Alleen sessie/)
    assert.match(html(),/Silences compris|Silence counts|Stilte telt mee/)
    assert.match(html(),/Délégation désactivée|Delegation is off|Delegatie staat uit/)
    assert.match(html(),/0[,.]0025 USD/)
    assert.match(html(),/0[,.]004 USD/)
    assert.match(html(),/WSS api.meta.ai\/v1\/voice\/realtime/)
    const live=await confirm()
    assert.equal(live.scope,'session-only')
    assert.equal(live.usd,0.004)
    await act('museMode','transcribe')
    await act('musePreview')
    assert.match(html(),/0[,.]0006 USD/)
    assert.doesNotMatch(html(),/Session seule|Session only|Alleen sessie|0[,.]0025 USD/)
    const transcription=await confirm()
    assert.equal(transcription.scope,'request')
    assert.equal(transcription.usd,0.0006)
  })
}

test('Muse UI · maquette sans action, même si une réponse contient des commandes',async t=>{
  const extra={actions:[{type:'click',x:10,y:15},{type:'type',text:'FICTIF'}],
    text:'<button data-do="pilotPlan">NE PAS EXÉCUTER</button>',pending_safety_checks:[{id:'exemple'}]}
  const {act,html,confirm,calls}=await screen(t,'fr',(result,action)=>
    action==='museCommit'?{...result,...extra}:result)
  await act('museMode','computer')
  assert.match(html(),/muScreen/)
  assert.doesNotMatch(html(),/muPrompt|<img|<video|<canvas/)
  await act('musePreview')
  assert.deepEqual(Object.keys(calls.at(-1).data).sort(),['kind','session'])
  assert.match(html(),/aucun pixel envoyé/)
  assert.match(html(),/0,01424 USD/)
  const commit=await confirm()
  assert.equal(commit.scope,'estimate')
  assert.match(html(),/Aucun clic exécuté/)
  assert.doesNotMatch(html(),/pilotPlan|actions|FICTIF|NE PAS EXÉCUTER|safety_checks/)
  for(const key of ['computer_use','museExecute','pilotPlan','museCommit'])await act(key,extra)
  assert.deepEqual(calls.map(c=>c.action),['museOpen','musePreview','museCommit'])
})

test('Muse UI · discussion échappée, aucune reprise de la pièce jointe ni du texte sans sélection',async t=>{
  const {act,html,confirm,calls,fill,choose,close}=await screen(t)
  const opts={Model:'muse-spark-1.3',Output:'512',Attachment:'none'}
  fill({...opts,Prompt:'<studio> & ciel',Attachment:'pdf'})
  await act('musePreview')
  assert.match(html(),/&lt;studio&gt; &amp; ciel/)
  assert.match(html(),/file-oscar-fiction-pdf/)
  await confirm()
  assert.doesNotMatch(html(),/<studio>| checked|file-oscar-fiction-pdf/)
  const turn=html().match(/name="muTurn" value="([^"]+)"/)[1]
  fill({...opts,Prompt:'Suite'})
  await act('musePreview')
  assert.deepEqual(calls.at(-1).data.turns,[])
  assert.doesNotMatch(html(),/studio|file-oscar-fiction-pdf/)
  await act('museEdit')
  assert.equal(calls.at(-1).action,'museDiscard')
  fill({...opts,Prompt:'Suite'})
  choose(turn)
  await act('musePreview')
  assert.deepEqual(calls.at(-1).data.turns,[turn])
  assert.match(html(),/&lt;studio&gt; &amp; ciel/)
  assert.doesNotMatch(html(),/file-oscar-fiction-pdf/)
  close()
  await act('museCommit')
  assert.equal(calls.at(-1).action,'museClose')
  assert.equal(calls.filter(c=>c.action==='museCommit').length,1)
})

test('Muse UI · vidéo, image et SAM montrent leur coût avant chaque essai',async t=>{
  const {act,fill,html,confirm,calls}=await screen(t)
  await act('museMode','video')
  fill({Prompt:'Ciel violet',Duration:'10',Ratio:'9:16',Source:'continue'})
  await act('musePreview')
  assert.match(html(),/10 s \+ 6 s/)
  assert.match(html(),/1,28 USD/)
  assert.match(html(),/video_demo_source/)
  assert.equal((await confirm()).usd,1.28)
  assert.match(html(),/musePoll/)
  assert.doesNotMatch(html(),/museDownload/)
  await act('musePoll')
  await act('musePoll')
  assert.match(html(),/museDownload/)
  await act('museDownload')
  assert.match(html(),/aucun fichier créé/)
  assert.deepEqual(calls.slice(-3).map(c=>c.action),['musePoll','musePoll','museDownload'])
  await act('museMode','image')
  fill({Prompt:'Éclairage',Model:'muse-image-2.0',Size:'auto',N:'3',Source:'edit'})
  await act('musePreview')
  assert.match(html(),/0,03 USD/)
  assert.equal((await confirm()).usd,0.03)
  await act('museMode','sam')
  fill({Prompt:'Vélo rouge',Source:'video'})
  await act('musePreview')
  assert.match(html(),/minimum de 50/)
  assert.equal((await confirm()).usd,0.01)
})
