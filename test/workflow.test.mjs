import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from '../workflow.mjs'

const agents = ['alpha','beta','gamma'].map(id => ({id, mode: 'api', model: 'test', name: id}))
const plan = {tasks: [{title: 'Accueil', goal: 'Livrer index.html'}]}
const bid = (author, reviewer) => ({offers:[{task:'t1', author, reviewer}], note:'Contribution.'})
const draft = (path='index.html', content='Accueil') => ({summary:'Présentation prête.',files:[{path,content}]})
const ok = {approved:true,feedback:'Vérifié.'}
const redo = {approved:false,feedback:'Il faut un titre.'}
const init = [plan,bid(4,9),bid(10,10),bid(0,0)]
const ctx = {agents,brief:'Portfolio',notes:'Note commune.'}

async function scenario(replies) {
  const calls = [], events = []
  const result = await run({...ctx, ask: async args => {
    const next = replies[calls.length]
    calls.push(args)
    assert.ok(next, 'Appel imprévu')
    return typeof next === 'string' ? next : JSON.stringify(next)
  }, emit: e => events.push(e)})
  return {calls,events,result,last:events.at(-1)}
}

test('la meilleure paire distincte est choisie, la correction est transmise et seule la dernière version validée sort', async () => {
  const corrected = draft('index.html', '<h1>Accueil</h1>')
  const {calls,events,result,last} = await scenario([
    ...init, draft(), redo, corrected, '```json\n'+JSON.stringify(ok)+'\n```'
  ])
  assert.equal(result.approved,true)
  assert.deepEqual(calls.map(c=>c.id),['alpha','alpha','beta','gamma','beta','alpha','beta','alpha'])
  assert.ok(calls.every(c=> c.prompt.includes(ctx.notes) && c.prompt.includes(ctx.brief)))
  assert.ok(calls[6].prompt.includes(redo.feedback))
  assert.ok(calls[7].prompt.includes(corrected.files[0].content))
  assert.deepEqual(events.filter(e=>e.tasks).map(e=>e.tasks[0].status),
    ['pending','working','review','revision','working','review','approved','approved'])
  assert.equal(last.type,'result')
  assert.deepEqual(last.files,corrected.files)
  assert.ok(events.slice(0,-1).every(e=>!e.files))
})

test('après deux corrections infructueuses, la tâche est bloquée et aucun fichier refusé ne sort', async () => {
  const {result,last,calls} = await scenario([...init,draft(),redo,draft(),redo,draft(),redo])
  assert.equal(result.approved,false)
  assert.equal(last.tasks[0].status,'blocked')
  assert.deepEqual(last.files,[])
  assert.equal(calls.length,10)
})

test('des commentaires absents ou longs ne bloquent pas les notes valides et les fichiers restent intacts',async () => {
  const long='a'.repeat(238)+'🟣'+' texte'.repeat(50)
  const {calls,events,result,last}=await scenario([
    plan, {...bid(4,9),note:long}, {offers:bid(10,10).offers}, {...bid(0,0),note:''},
    {...draft(),summary:long}, ok
  ])
  assert.equal(result.approved,true)
  assert.equal(calls.length,6)
  assert.equal(calls[4].id,'beta')
  assert.equal(calls[5].id,'alpha')
  assert.deepEqual(last.files,draft().files)
  assert.ok(events.some(e=>e.message.includes('… Production')))
  assert.ok(events.every(e=>e.message.isWellFormed()&&!e.message.includes('undefined')))
})
test('les notes incohérentes et les décisions sans justification restent refusées',async()=>{
  await assert.rejects(scenario([plan,bid(20,1)]),/Scores/)
  const {result,last}=await scenario([...init,draft(),{approved:true,feedback:''}])
  assert.equal(result.approved,false)
  assert.equal(last.files.length,0)
})
test('un verdict ambigu ne vaut pas validation',async () => {
  const {result,last} = await scenario([...init,draft(),{approved:'true',feedback:'ok'}])
  assert.equal(result.approved,false)
  assert.deepEqual(last.files,[])
})

test('les chemins non portables et les conflits de fichiers ne passent pas le contrôle',async () => {
  for (const invalid of ['../dossier', '/index.html', 'CON.txt', '.oscar-ia/projet', 'C:\\x', 'docs/a.', 'docs//x']) {
    const {calls,last} = await scenario([...init,draft(invalid),draft(),ok])
    assert.equal(calls[5].id,'beta')
    assert.deepEqual(last.files,draft().files)
  }
  const {last} = await scenario([...init,
    {...draft(),files:[...draft('a').files,...draft('A/test').files]}, 'JSON invalide', draft('docs/test.md'), ok])
  assert.deepEqual(last.files,draft('docs/test.md').files)
})

test('la tâche suivante reçoit les comptes rendus et ne peut pas écraser le travail précédent',async () => {
  const two = {tasks:[...plan.tasks,{title:'Mise en forme',goal:'style.css'}]}
  const bids = init.slice(1).map(b=>({...b,offers:[...b.offers,{task:'t2',author:8,reviewer:7}]}))
  const {calls,last} = await scenario([two,...bids,draft(),ok,draft('INDEX.html'),draft('style.css'),ok])
  assert.ok(calls[6].prompt.includes(ok.feedback))
  assert.ok(calls[6].prompt.includes(draft().summary))
  assert.ok(calls[7].prompt.includes('Conflit de noms'))
  assert.deepEqual(last.files.map(f=>f.path),['index.html','style.css'])
})

test('les équipes mixtes et les doublons sont refusés avant tout appel',async () => {
  await assert.rejects(run({...ctx,agents:[agents[0],{...agents[1],mode:'demo'}]}),/séparées/)
  await assert.rejects(run({...ctx,agents:[agents[0],agents[0]]}),/distinctes/)
})

test('un incident de transport interrompt la tâche sans relance payante',async () => {
  let index = 0
  await assert.rejects(run({...ctx, emit:()=>{},ask:async()=>{
    if (index++ === init.length) throw Error('Déconnecté')
    return JSON.stringify(init[index-1])
  }}),/Déconnecté/)
  assert.equal(index,init.length+1)
})

test('le signal arrête le travail sans publier de résultat', async () => {
  const ctl = new AbortController()
  const events = []
  await assert.rejects(run({...ctx,signal:ctl.signal,emit:e=>events.push(e),
    ask: async ({signal})=>{assert.equal(signal,ctl.signal);ctl.abort();return JSON.stringify(plan)}}),{name:'AbortError'})
  assert.equal(events.length,1)
  assert.ok(events.every(e=>e.type!=='result'))
})

test('la démonstration est explicite et hors ligne, avec une révision et deux fichiers prêts à exporter',async () => {
  const events = []
  const result = await run({...ctx,agents:agents.map(a=>({...a,mode:'demo'})),emit:e=>events.push(e),
    ask:()=>assert.fail('Pas de connexion en démonstration')})
  assert.match(events[0].message,/Simulation/)
  assert.ok(result.approved)
  assert.ok(events.some(e=>e.tasks?.some(t=>t.status==='revision')))
  assert.ok(events.at(-1).tasks.every(t=>t.author!==t.reviewer))
  const files = events.at(-1).files
  assert.deepEqual(files.map(f=>f.path),['index.html','style.css'])
  assert.ok(files[0].content.includes('href="style.css"'))
  assert.ok(files[1].content.includes('@media'))
})
