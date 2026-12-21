import test from 'node:test'
import assert from 'node:assert/strict'
import {groups,cleanText,projectEntries} from '../second-brain-export.mjs'
import {exampleProject} from '../second-brain-example.mjs'

// The reserved in-memory Oscar example is the only project used here.
async function fixture(){
  const lab=exampleProject()
  try{return await lab.handle('sbExample')}finally{lab.close()}
}

test('Export · sept projections stables, aucun champ secondaire ni journal brut',async()=>{
  const p=await fixture(),s=p.sessions[0]
  assert.deepEqual(groups,['project','team','notes','private','missions','decisions','creations'])
  assert.ok(Object.isFrozen(groups))
  const marker='hors-sélection'
  p.root=p.preferences=p.vault=p.account=s.output=s.trace=s.files[0].extra=marker
  s.files[0].path='hors-selection/carton.txt'
  p.team[0].credential=p.notes[0].metadata=s.tasks[0].history=marker
  const review=s.events[0]
  s.events.push({type:'log',agent:review.agent,message:marker},
    {...review,agent:'oscar-system',message:review.message+marker},
    {...review,agent:s.tasks[0].author,message:review.message+marker},
    {...review,message:'Message technique · '+marker})
  const entries=projectEntries(p,groups)
  assert.equal(entries.length,8)
  for(const entry of entries)assert.deepEqual(Object.keys(entry),['group','title','body'])
  assert.doesNotMatch(JSON.stringify(entries),/hors-/)
  assert.equal(entries.find(e=>e.group==='creations').title,'carton.txt')
  assert.match(entries.find(e=>e.group==='decisions').body,/Conserver le contraste/)
  for(const g of groups)assert.deepEqual(projectEntries(p,[g]),entries.filter(e=>e.group===g))
})

test('Export · seule la valeur booléenne true classe une note comme partagée',async()=>{
  const p=await fixture()
  for(const value of [undefined,false,0,1,'true',null]){
    if(value===undefined)delete p.notes[0].shared
    else p.notes[0].shared=value
    assert.deepEqual(projectEntries(p,['notes']).map(e=>e.title),[p.notes[1].title])
    assert.deepEqual(projectEntries(p,['private']).map(e=>e.title),[p.notes[0].title])
  }
  Object.defineProperty(p.notes[0],'body',{get(){assert.fail('lecture privée')}})
  Object.defineProperty(p,'sessions',{get(){assert.fail('lecture des missions')}})
  assert.equal(projectEntries(p,['notes']).length,1)
  assert.throws(()=>projectEntries(p,['private']),/bloqué/)
})

test('Export · refus des formes sensibles, y compris les liens incorporés et encodés',async()=>{
  const p=await fixture()
  const samples=[
    'MODEL_API_KEY','LM_API_TOKEN','OSCAR_LLAMATOKEN','X-Oscar','OPENAI_API_KEY',
    'sb_exemple','sk-exemple','gmk_live_exemple','Bearer exemple','Basic exemple',
    'Authorization: exemple','Cookie: exemple','"access_token": "exemple"',
    'os_'+'a'.repeat(48), 'a'.repeat(32),'X'.repeat(40),
    'file:///tmp/exemple','~/Documents/exemple','C:\\Users\\exemple','C:/Users/exemple',
    '\\\\machine\\dossier','/private/var/exemple','[dossier](/Users/exemple)',
    'http://127.0.0.1:1234/#exemple','https://exemple@exemple.invalid/',
    '[fiche](https://exemple.invalid/?key=exemple)','https://exemple.invalid/#access_token=exemple',
    'https://exemple.invalid/?page=1&amp;X-Amz-Signature=exemple',
    'https://exemple.invalid/?co%64e=exemple','%252Fhome%252Fexemple',
    'x\u0000y','x\u202ey','\ud800'
  ]
  for(const value of samples){
    assert.equal(cleanText(value),false)
    p.notes[0].body=value
    assert.throws(()=>projectEntries(p,groups),/bloqué/)
    assert.equal(projectEntries(p,['notes']).length,1)
  }
  for(const value of ['Studio · 16:9','[[Palette]]','[Site](https://second-brain.yconlab.net)','Cadre à 100 %'])
    assert.equal(cleanText(value),true)
})

test('Export · sessions validées ou bloquées uniquement, aucun livrable non validé',async()=>{
  const p=await fixture(),s=p.sessions[0]
  s.status='blocked'
  s.tasks[0].status='blocked'
  s.events[0].message='« Carton de fin » reste à vérifier. Ajuster le contraste.'
  assert.match(projectEntries(p,['decisions'])[0].body,/Ajuster le contraste/)
  assert.throws(()=>projectEntries(p,['creations']),/Aucun élément/)
  for(const status of ['running','interrupted','error','stopped']){
    s.status=status
    assert.throws(()=>projectEntries(p,['missions','decisions','creations']),/Aucun élément/)
  }
})

test('Export · aucune conversion implicite, aucun lot partiel, aucune troncature',async()=>{
  const original=await fixture()
  for(const change of [
    p=>{p.name='x'.repeat(101)}, p=>{p.notes[0].body='Studio '.repeat(572)},
    p=>{p.team[0].model={}},p=>{p.team[0].mode='unknown'},p=>{p.sessions[0].summary=[]},
    p=>{p.sessions[0].date='2026-02-31'},p=>{p.sessions[0].status='unknown'},
    p=>{p.sessions[0].tasks[0].reviewer=null},p=>{p.sessions[0].events[0].message+='\ntrace'},
    p=>{p.sessions[0].files[0].path='../sortie.txt'},p=>{p.sessions[0].files[0].path='trace.log'},
    p=>{p.sessions[0].files[0].content=42},p=>{p.notes.length++},
    p=>{p.notes.push(...Array(30).fill(p.notes[1]))}
  ]){
    const p=structuredClone(original)
    change(p)
    assert.throws(()=>projectEntries(p,groups),/bloqué/)
  }
  for(const choice of [[],['logs'],['team','team'],Array(1),['__proto__']])
    assert.throws(()=>projectEntries(original,choice))
  original.notes[1].body='abc '.repeat(1000)
  assert.equal(projectEntries(original,['notes'])[0].body,original.notes[1].body)
})
