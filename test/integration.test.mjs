import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync, readFileSync, writeFileSync, realpathSync, rmSync, existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setTimeout as wait} from 'node:timers/promises'
import {application,sample} from '../core.mjs'
import {run} from '../workflow.mjs'

const team = ['a','b'].map(id=>({id,mode:'api',model:'test'}))
const providers = async () => team.map(({id,mode,model})=>({
  id, name:'Agent '+id, modes:[{id:mode,ready:true,models:[model],defaultModel:model}]
}))
const brief = 'Écrire la présentation du portfolio.'
const completion = [
  {tasks:[{title:'Présentation',goal:'Rédiger docs/intro.md'}]},
  {offers:[{task:'t1',author:10,reviewer:5}],note:'Je propose de rédiger.'},
  {offers:[{task:'t1',author:6,reviewer:9}],note:'Je propose de contrôler.'},
  {summary:'Première version.',files:[{path:'docs/intro.md',content:'Camille'}]},
  {approved:false,feedback:'Ajouter la spécialité.'},
  {summary:'Version complétée.',files:[{path:'docs/intro.md',content:'Camille, photographe.'}]},
  {approved:true,feedback:'Identité et rôle précisés.'}
]

function fixture(t) {
  const home=realpathSync(mkdtempSync(join(tmpdir(),'oscar-integration-')))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  return {home,open:ask=>application({home,providers,ask,run})}
}
function answers(calls, replies=completion) {
  return async request=>{
    const reply = replies[calls.length]
    calls.push(request)
    assert.ok(reply,'Appel imprévu')
    return JSON.stringify(reply)
  }
}
async function finished(handle,id) {
  const deadline=Date.now()+15000
  while ((await handle('init')).live) {
    if (Date.now()>deadline) assert.fail('Le traitement ne se termine pas')
    await wait(25)
  }
  return (await handle('get',{id})).sessions[0]
}

test('projet existant, mémoire, contrôle croisé, sauvegarde et exports successifs',async t=>{
  const {home,open}=fixture(t), calls=[]
  let handle=open(answers(calls))
  const folder=mkdtempSync(join(home,'projet-'))
  writeFileSync(join(folder,'intro.md'),'Texte initial')
  const {id}=await handle('create',{existing:true,folder,brief})
  await handle('configure',{id,brief,team})
  const memory=await handle('note',{id,title:'Rouge',body:'Palette choisie.',shared:true})
  await handle('note',{id,title:'Direction',body:'Voir [[Rouge]].',shared:true})
  await handle('note',{id,title:'Personnel',body:'Note confidentielle.',shared:false})
  const renamed=await handle('note',{id,noteId:memory.notes[0].id,title:'Cuivre',body:'Palette choisie.',shared:true})
  assert.equal(renamed.notes[1].body,'Voir [[Cuivre]].')
  await handle('run',{id,brief,team})
  const session=await finished(handle,id)
  assert.equal(session.status,'approved')
  assert.equal(session.tasks[0].author,'a')
  assert.equal(session.tasks[0].reviewer,'b')
  assert.equal(session.tasks[0].status,'approved')
  assert.ok(session.events.some(e=>e.message.includes('Ajouter la spécialité.')))
  assert.equal(calls.length,7)
  assert.ok(calls.every(({prompt})=>prompt.includes('[[Cuivre]]')&&!prompt.includes('Note confidentielle.')))
  assert.ok(!existsSync(join(folder,'Livrables')))
  handle=open(answers([]))
  assert.equal((await handle('init')).projects[0].id,id)
  assert.deepEqual((await handle('get',{id})).sessions[0],session)
  const exportOnce=async()=> (await handle('export',{id,session:session.id})).sessions[0].output
  const first=await exportOnce()
  assert.equal(readFileSync(join(first,'docs','intro.md'),'utf8'),'Camille, photographe.')
  writeFileSync(join(first,'docs','intro.md'),'Retouche manuelle')
  const second=await exportOnce()
  assert.notEqual(first,second)
  assert.equal(readFileSync(join(first,'docs','intro.md'),'utf8'),'Retouche manuelle')
  assert.equal(readFileSync(join(second,'docs','intro.md'),'utf8'),'Camille, photographe.')
  assert.equal(readFileSync(join(folder,'intro.md'),'utf8'),'Texte initial')
})

test('interruption, arrêt manuel, incident fournisseur et reprise sur une nouvelle mission',async t=>{
  const {open}=fixture(t)
  let handle=open(async ({signal})=>wait(60000,'', {signal}))
  const folder=(await handle('init')).base
  const {id,root}=await handle('create',{folder,name:'Suite',brief})
  const params={id,brief,team}
  await assert.rejects(handle('run',{...params,team:team.slice(0,1)}))
  await handle('run',params)
  assert.equal((await handle('init')).live,id)
  await assert.rejects(handle('note',{id,title:'Attendre',body:'Test.'}))
  await assert.rejects(handle('run',params))
  const path=join(root,'.oscar-ia','project.json')
  // Capture an actual in-flight checkpoint, close its pending request and
  // replay that checkpoint to simulate a process which disappeared.
  const snapshot=readFileSync(path)
  assert.equal(JSON.parse(snapshot).sessions[0].status,'running')
  await handle('cancel',{id})
  const stopped=await finished(handle,id)
  assert.equal(stopped.status,'stopped')
  await assert.rejects(handle('export',{id,session:stopped.id}))
  writeFileSync(path,snapshot)
  handle=open(async ()=>{throw Error('Indisponible')})
  const interrupted=await finished(handle,id)
  assert.equal(interrupted.status,'interrupted')
  assert.equal(interrupted.id,stopped.id)
  await assert.rejects(handle('export',{id,session:interrupted.id}))
  await handle('run',params)
  const failed=await finished(handle,id)
  assert.equal(failed.status,'error')
  assert.match(failed.summary,/Indisponible/)
  await assert.rejects(handle('export',{id,session:failed.id}))
  handle=open(answers([]))
  await handle('run',params)
  const succeeded=await finished(handle,id)
  assert.equal(succeeded.status,'approved')
  const current=await handle('get',{id})
  assert.deepEqual(current.sessions.map(s=>s.status),['approved','error','interrupted'])
  assert.equal(new Set(current.sessions.map(s=>s.id)).size,3)
})

test('un refus répété laisse les propositions exclues de l’export',async t=>{
  const replies=[...completion.slice(0,-1),completion[4],completion[5],completion[4]]
  const {open}=fixture(t)
  const handle=open(answers([],replies))
  const {id}=await handle('create',{folder:(await handle('init')).base,name:'Contrôle',brief})
  await handle('run',{id,brief,team})
  const session=await finished(handle,id)
  assert.equal(session.status,'blocked')
  assert.equal(session.files.length,0)
  await assert.rejects(handle('export',{id,session:session.id}))
})

test('démo locale depuis la création du projet jusqu’au site HTML exporté',async t=>{
  const {open}=fixture(t)
  const handle=open(()=>assert.fail('Appel externe en simulation'))
  const {id,brief}=await handle('create',{folder:(await handle('init')).base,name:'Démo',demo:true})
  assert.equal(brief,sample)
  await handle('run',{id})
  const session=await finished(handle,id)
  assert.equal(session.status,'approved')
  assert.equal(session.tasks.length,2)
  assert.ok(session.tasks.every(t=>t.status==='approved' && t.author!==t.reviewer))
  const {output}=(await handle('export',{id,session:session.id})).sessions[0]
  assert.match(readFileSync(join(output,'index.html'),'utf8'),/href="style.css"/)
  assert.match(readFileSync(join(output,'style.css'),'utf8'),/@media/)
})
