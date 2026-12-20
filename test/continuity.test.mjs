import test from 'node:test'
import assert from 'node:assert/strict'
import {run} from '../workflow.mjs'

const file=(path,content)=>({path,content})
const agents=['a','b'].map(id=>({id,mode:'api',model:'test'}))
const page=file('site/index.html','Ancienne présentation.')
const css=file('site/style.css','body { margin: 0 }')
const improved=file(page.path,'Nouvelle présentation.')
const extra=file('site/contact.md','Nous écrire.')
const draft=(...files)=>({files,summary:'Proposition.'})
const yes={approved:true,feedback:'Conforme.'}
const no={approved:false,feedback:'Fonctionnalité perdue.'}

async function scenario(previous,replies,{tasks=1,team=agents,brief='Actualiser la page.',notes=''}={}) {
  const calls=[], events=[]
  const plan=Array.from({length:tasks},(_,i)=>({title:'Tâche '+(i+1),goal:'Mettre à jour un fichier.'}))
  const bid={offers:plan.map((_,i)=>({task:'t'+(i+1),author:9,reviewer:7})),note:'Candidature.'}
  const responses=[{tasks:plan},bid,bid,...replies]
  const result=await run({brief,notes,previous,agents:team,emit:event=>events.push(event),
    ask:async request=>{
      const response=responses[calls.length]
      assert.ok(response,'Appel imprévu')
      calls.push(request)
      return JSON.stringify(response)
    }})
  return {calls,events,result,last:events.at(-1)}
}

test('reprise explicite, référence partagée en lecture seule et fusion sans perte',async()=>{
  const previous=Object.freeze([Object.freeze({...page,private:'Ne pas inclure'}),Object.freeze({...css})])
  const {calls,events,result,last}=await scenario(previous,[draft(improved,extra),yes])
  assert.ok(result.approved)
  assert.deepEqual(last.files,[improved,css,extra])
  assert.ok(calls.every(({prompt})=>prompt.includes('lecture seule') && prompt.includes('remplacement complet')
    && prompt.includes(page.content) && prompt.includes(css.content) && !prompt.includes('Ne pas inclure')))
  assert.ok(calls.at(-1).prompt.includes('régression'))
  assert.ok(calls.at(-1).prompt.includes(improved.content))
  assert.ok(events.slice(0,-1).every(event=>!event.files))
  assert.match(result.summary,/approuvés · 2/)
  assert.match(result.summary,/conservées · 1/)
})

test('après trois refus, seuls les fichiers de référence et les autres tâches validées sont conservés',async()=>{
  const rejected=draft(improved,file('perdu.txt','Contenu rejeté.'))
  const {result,last}=await scenario([page,css],[draft(extra),yes,rejected,no,rejected,no,rejected,no],{tasks:2})
  assert.equal(result.approved,false)
  assert.deepEqual(last.files,[page,css,extra])
  assert.deepEqual(last.tasks.map(t=>t.status),['approved','blocked'])
  assert.match(result.summary,/approuvés · 1/)
  assert.match(result.summary,/conservées · 2/)
  assert.match(result.summary,/non validés sont exclus/)
})

test('un verdict invalide préserve le fichier initial et ne crédite aucune modification',async()=>{
  const {result,last}=await scenario([page],[draft(improved),{approved:'true',feedback:'?'}])
  assert.equal(result.approved,false)
  assert.deepEqual(last.files,[page])
  assert.match(result.summary,/approuvés · 0/)
})

test('aucune seconde tâche ne peut remplacer les travaux déjà approuvés dans cette mission',async()=>{
  const {last,calls}=await scenario([page],[draft(improved),yes,draft(page),draft(extra),yes],{tasks:2})
  assert.deepEqual(last.files,[improved,extra])
  assert.ok(calls.at(-2).prompt.includes('Conflit de noms'))
})

test('les références identiques sont dédupliquées, les copies inchangées restent des versions antérieures',async()=>{
  const {last,result}=await scenario([page,{...page}],[draft(page),yes])
  assert.deepEqual(last.files,[page])
  assert.match(result.summary,/approuvés · 0/)
  assert.match(result.summary,/conservées · 1/)
})

test('les noms ambigus de la proposition sont refusés avant le contrôle',async()=>{
  for (const path of ['site/INDEX.html','site','site/index.html/sous-fichier.txt']) {
    const {calls,last}=await scenario([page],[draft(file(path,'Autre.')),draft(extra),yes])
    assert.equal(calls.length,6)
    assert.ok(calls[4].prompt.includes('Conflit de noms'))
    assert.deepEqual(last.files,[page,extra])
  }
})

test('validation avant le premier envoi, y compris si un modèle distant précède le modèle local',async()=>{
  let called=0
  const verify=(previous,brief='Rapport')=>run({brief,previous,agents:[agents[0],{...agents[1],mode:'local'}],
    emit:()=>{},ask:()=>{called++;throw Error('Envoi imprévu')}})
  for(const previous of [[page,improved],[page,file('SITE/index.html','X')],[page,file('site','X')],
      [file('site/index.html/suite','X'),page],[file('../test','X')],[file('NUL.md','X')],[file('ok.md','')]]) {
    await assert.rejects(verify(previous),/Conflit|autorisé|invalide/)
  }
  await assert.rejects(verify([file('a','x'.repeat(5000)),file('b','y'.repeat(5001))]),/10 000/)
  await assert.rejects(verify([file('a','x'.repeat(10000))],'z'.repeat(4000)),/Contexte insuffisant/)
  assert.equal(called,0)
})

test('10 000 caractères de référence admis avec une petite modification en mode compact',async()=>{
  const first=file('a.txt','x'.repeat(10000))
  const {calls,last}=await scenario([first],[draft(extra),yes],{team:[agents[0],{...agents[1],mode:'local'}]})
  assert.deepEqual(last.files,[first,extra])
  assert.ok(calls.every(call=>call.prompt.includes(first.content)))
  assert.ok(calls.filter(call=>call.mode==='local').every(call=>call.prompt.length<=15800))
})
