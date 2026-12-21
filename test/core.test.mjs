import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdirSync, mkdtempSync, realpathSync, rmSync, readFileSync, readdirSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {setImmediate as tick} from 'node:timers/promises'
import {application} from '../core.mjs'
import {run} from '../workflow.mjs'

const brief='Créer un site.'
const team=['a','b'].map(id=>({id,mode:'relay',model:'application'}))
const providers=async()=>team.map(({id,mode})=>({id,name:id,modes:[{id:mode,ready:true}]}))
async function fixture(t){
  const home=realpathSync(mkdtempSync(join(tmpdir(),'oscar-core-')))
  t.after(()=>rmSync(home,{recursive:true,force:true}))
  const open=()=>application({home,providers,run,ask:()=>assert.fail('Appel non attendu')})
  const handle=open()
  const {id,root}=await handle('create',{folder:home,name:'Essai',brief})
  return {home,id,open,handle,path:join(root,'.oscar-ia','project.json')}
}

test('Aperçu V2 bêta 10 · index et préférences distincts de l’Aperçu 5 et de la production',async t=>{
  const {home,open,id}=await fixture(t)
  const old=join(home,'.oscar-ia-preview-5')
  mkdirSync(old)
  writeFileSync(join(old,'projects.json'),'[{"id":"previous"}]')
  writeFileSync(join(old,'preferences.json'),'{"lang":"nl","done":true}')
  const preview=()=>application({home,preview:true})
  const handle=preview(), initial=await handle('init')
  assert.equal(initial.base,join(home,'Oscar IA Aperçu V2 bêta 10'))
  assert.deepEqual(initial.projects,[])
  assert.deepEqual(initial.settings,{lang:'fr',done:true})
  await handle('settings',{folder:initial.base,lang:'en'})
  const created=await handle('create',{folder:initial.base,name:'Séparé',brief})
  assert.deepEqual(JSON.parse(readFileSync(join(home,'.oscar-ia-preview-v2b10','projects.json'),'utf8')).map(p=>p.id),[created.id])
  const fresh=await preview()('init')
  assert.equal(fresh.settings.lang,'en')
  assert.deepEqual(fresh.projects.map(p=>p.id),[created.id])
  const live=await open()('init')
  assert.deepEqual(live.projects.map(p=>p.id),[id])
  assert.deepEqual(live.settings,{})
  assert.equal(readFileSync(join(old,'projects.json'),'utf8'),'[{"id":"previous"}]')
  assert.equal(readFileSync(join(old,'preferences.json'),'utf8'),'{"lang":"nl","done":true}')
})

for(const action of ['cancel','shutdown']){
  test(action+' confirme seulement après avoir enregistré l’arrêt et invalidé le transfert',async t=>{
    const {id,handle,open,path}=await fixture(t)
    await handle('run',{id,brief,team})
    const {request}=await handle('get',{id})
    assert.ok(request?.id)
    await handle(action,{id})
    const saved=JSON.parse(readFileSync(path,'utf8'))
    assert.equal(saved.sessions[0].status,'stopped')
    await assert.rejects(handle('reply',{id,request:request.id,answer:'{}'}),/active/)
    const next=action==='shutdown'?open():handle
    await next('note',{id,title:'Reprise',body:'Ne pas perdre cette note.'})
    await next('run',{id,brief,team})
    await tick()
    const after=await next('get',{id})
    assert.equal(after.notes[0].title,'Reprise')
    assert.deepEqual(after.sessions.map(s=>s.status),['running','stopped'])
    assert.notEqual(after.request.id,request.id)
    await next('cancel',{id})
    await tick()
  })
}

test('des préférences tronquées ne verrouillent pas le projet et ne créent pas de mission fantôme',async t=>{
  const {home,id,handle,path,open}=await fixture(t)
  const prefs=join(home,'.oscar-ia','preferences.json')
  writeFileSync(prefs,'{"lang":')
  await assert.rejects(handle('run',{id,brief,team}))
  assert.equal(JSON.parse(readFileSync(path,'utf8')).sessions.length,0)
  const init=await handle('init')
  assert.equal(init.live,null)
  assert.equal(init.projects[0].id,id)
  assert.deepEqual(init.settings,{})
  const backup=readdirSync(join(home,'.oscar-ia')).find(name=>name.startsWith('preferences.json.corrupt-'))
  assert.ok(backup)
  assert.equal(readFileSync(join(home,'.oscar-ia',backup),'utf8'),'{"lang":')
  await handle('settings',{folder:home,lang:'fr'})
  assert.equal((await open()('init')).settings.lang,'fr')
  await handle('run',{id,brief,team})
  await handle('cancel',{id})
  await tick()
})

test('une réponse tardive après arrêt ne peut pas écraser la nouvelle mission',async t=>{
  const {home,id,path}=await fixture(t)
  let release
  const pending=new Promise(resolve=>{release=resolve})
  const automatic=team.map(t=>({...t,mode:'api'}))
  const app=application({home,run,providers:async()=>automatic.map(({id})=>({
    id,name:id,modes:[{id:'api',ready:true},{id:'relay',ready:true}]
  })),ask:()=>pending})
  await app('run',{id,brief,team:automatic})
  await app('cancel',{id})
  await app('run',{id,brief:'Nouvelle mission.',team})
  const before=readFileSync(path,'utf8')
  release('{"tasks":[{"title":"Test","goal":"Résultat en retard."}]}')
  await tick()
  assert.equal((await app('init')).live,id)
  assert.equal(readFileSync(path,'utf8'),before)
  await app('cancel',{id})
})
