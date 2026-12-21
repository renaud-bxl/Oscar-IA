import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {secondBrain} from '../second-brain.mjs'

const source=readFileSync(new URL('../public/second-brain.js',import.meta.url),'utf8')
// Only the DOM and host RPC are emulated. The offline scenario uses the real
// session service and copies values at the same boundary as the JSON bridge.
function screen(lang='fr',host){
  const p={id:'a',name:'A',brief:'Original',team:[{name:'Oscar',id:'oscar',mode:'local',model:'test'}],
    notes:[{id:'one',title:'Title <a>',body:'Écriture & copie',shared:false}]}
  const els={}, events={}, calls=[],dialog={open:false}
  const service=secondBrain()
  let html=''
  const ctx=createContext({p,dialog,structuredClone,document:{addEventListener:(key,handler)=>events[key]=handler},
    btn:(a,t,i,c,v,attr)=>'<button data-do="'+a+'" '+(attr||'')+'>'+t+'</button>',icon:()=>'',
    e:s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    L:(fr,en,nl)=>({fr,en,nl})[lang],close:()=>dialog.open=false,change:async()=>{},
    modal:(title,body,foot)=>{html=body+foot;dialog.open=true},
    rpc:async(key,payload)=>{
      const d=structuredClone(payload)
      calls.push({key,d})
      return host?host(key,d):service.handle(key,d,p,()=>p)
    },$:q=>els[q],all:q=>els[q]||[]})
  runInContext(source,ctx)
  return {...runInContext('({sbAct,sbCard,sbMission,sbClosed})',ctx),p,els,events,calls,html:()=>html}
}

for(const lang of ['fr','en','nl']){
  test('Second Brain · '+lang+' · aperçu, copie privée puis lecture sans IA',async()=>{
    const {p,els,calls,html,sbAct:act,sbCard,sbClosed,events}=screen(lang)
    const original=structuredClone(p)
    assert.match(sbCard(),/https:\/\/second-brain.yconlab.net/)
    assert.match(sbCard(),/gratuit|is free|gratis/)
    assert.match(sbCard(),/est un service payant|is a paid|betaalde dienst/)
    assert.equal(calls.length,0)
    await act('sbOpen')
    assert.match(html(),/sbWarn/)
    assert.equal(html().match(/<figure>/g).length,3)
    assert.doesNotMatch(html(),/Title|Écriture|sbCommit|<img|<iframe/)
    await act('sbConnect','demo')
    await act('sbWrite')
    assert.match(html(),/Title &lt;a&gt;/)
    assert.doesNotMatch(html(),/checked/)
    els['[name=sbNote]:checked']={value:'one'}
    await act('sbPrepareWrite')
    assert.match(html(),/Écriture &amp; copie/)
    assert.match(html(),/sbCommitWrite" disabled/)
    await act('sbCommitWrite')
    const submit=els['[data-do=sbCommitRead],[data-do=sbCommitWrite]']={}
    const confirm=els['#sbConfirm']={checked:true,id:'sbConfirm'}
    events.change({target:confirm})
    assert.equal(submit.disabled,true)
    await act('sbCommitWrite')
    assert.ok(!calls.some(c=>c.key==='sbCommitWrite'))
    const privateCheck=els['#sbPrivate']={checked:true,id:'sbPrivate'}
    events.change({target:privateCheck})
    assert.equal(submit.disabled,false)
    await act('sbCommitWrite')
    assert.equal(calls.filter(c=>c.key==='sbCommitWrite').length,1)
    await act('sbBack')
    await act('sbRead')
    assert.ok(!calls.some(c=>c.key==='sbSearch'))
    els['#sbQuery']={value:'Title',focus(){}}
    await act('sbPrepareSearch')
    assert.match(html(),/Title/)
    assert.ok(!calls.some(c=>c.key==='sbSearch'))
    await act('sbSearch')
    assert.match(html(),/Title &lt;a&gt;/)
    els['[name=sbMemory]:checked']=[{value:html().match(/name="sbMemory" value="([^"]+)"/)[1]}]
    await act('sbPrepareLookup')
    assert.ok(!calls.some(c=>c.key==='sbPrepareRead'))
    assert.doesNotMatch(html(),/Écriture/)
    await act('sbPrepareRead')
    assert.match(html(),/Écriture &amp; copie/)
    await act('sbCommitRead')
    assert.equal(calls.at(-1).key,'sbSimulate')
    assert.ok(!calls.some(c=>c.key==='run'))
    assert.deepEqual(p,original)
    sbClosed()
  })
}

test('Second Brain · fermer l’aperçu ou la recherche en cours invalide la sélection',async()=>{
  let finish
  const {sbAct:act,sbClosed,els,calls,html}=screen('fr',key=>{
    if(key==='sbStatus')return {mode:'demo',account:'Demo'}
    if(key==='sbPrepareWrite')return new Promise(resolve=>{finish=resolve})
  })
  await act('sbOpen')
  await act('sbWrite')
  els['[name=sbNote]:checked']={value:'one'}
  const pending=act('sbPrepareWrite')
  sbClosed()
  finish({ref:'draft',mode:'demo',account:'Demo',body:'Late result'})
  await pending
  assert.doesNotMatch(html(),/Late result/)
  assert.equal(calls.at(-1).key,'sbDiscard')
})

test('Second Brain · la confirmation correspond à l’équipe affichée au lancement, avec les options choisies',async()=>{
  const {sbAct:act,p,els,calls,sbMission,html}=screen('fr',key=>{
    if(key==='sbStatus')return {mode:'read',account:'Test'}
    if(key==='sbPrepareSearch')return {ref:'search',mode:'read',account:'Test',query:'Titre'}
    if(key==='sbSearch')return [{id:'item',title:'Titre'}]
    if(key==='sbPrepareLookup')return {ref:'lookup',mode:'read',account:'Test',records:[{id:'item',title:'Titre'}]}
    if(key==='sbPrepareRead')return {ref:'draft',mode:'read',account:'Test',memories:[{title:'Titre',body:'<script>'}]}
    if(key==='run')return true
    throw Error(key)
  })
  const original=structuredClone(p)
  sbMission()
  els['#budget']={value:'10'}
  els['#previous']={value:'v1'}
  els['#reviewPlan']={checked:true}
  p.team[0].model='modified'
  p.brief='changed'
  await act('sbMission')
  els['#sbQuery']={value:'Titre'}
  await act('sbPrepareSearch')
  await act('sbSearch')
  els['[name=sbMemory]:checked']=[{value:'item'}]
  await act('sbPrepareLookup')
  await act('sbPrepareRead')
  assert.match(html(),/&lt;script&gt;/)
  assert.doesNotMatch(html(),/modified/)
  await act('sbCommitRead')
  assert.ok(!calls.some(c=>c.key==='run'))
  els['#sbConfirm']={checked:true}
  await act('sbCommitRead')
  assert.deepEqual(calls.at(-1),{key:'run',d:{team:original.team,brief:original.brief,id:'a',budget:10,
    previous:'v1',approvePlan:true,secondBrain:{ref:'draft',confirmed:true}}})
})
