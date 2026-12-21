import test from 'node:test'
import assert from 'node:assert/strict'
import {cliActions,cliPreview,readCliFixture} from '../cli-preview.mjs'

const approved=({ref})=>({ref,confirmedContent:true,confirmedCost:true})
const refused=/Simulation CLI refusée/
function example(t){
  let now=1000
  const {handle,close}=cliPreview({clock:()=>now})
  const network=t.mock.method(globalThis,'fetch',()=>assert.fail('Réseau interdit'))
  t.after(()=>{close();assert.equal(network.mock.callCount(),0)})
  return {
    handle,close,advance:ms=>{now+=ms},
    prepare:id=>handle('cliPrepare',{id,simulation:true}),
    simulate:d=>handle('cliSimulate',approved(d))
  }
}

for(const id of ['gencode','muse']){
  test('CLI · '+id+' · contenu fixe, coût de simulation et deux accords explicites',async t=>{
    const f=example(t)
    const draft=await f.prepare(id)
    assert.deepEqual(Object.keys(draft).sort(),['command','id','login','prompt','ref','usd'])
    assert.equal(draft.id,id)
    assert.equal(draft.usd,0)
    assert.match(draft.login,id==='muse'?/dossier.*navigateur.*clé API.*confirmer/:/gencode login.*appareil.*fictif/)
    assert.equal(draft.command,id==='muse'?'muse exec "<prompt>"':'gencode run --format json')
    assert.match(draft.prompt,/JavaScript.*Sans fichiers ni outils/)
    const confirmation=approved(draft)
    for(const key of ['confirmedCost','confirmedContent']){
      for(const value of [false,'true',1,undefined]){
        await assert.rejects(f.handle('cliSimulate',{...confirmation,[key]:value}),refused)
      }
    }
    draft.id='autre'
    draft.command=draft.prompt='modification'
    draft.usd=1
    const [first,second]=await Promise.allSettled([f.simulate(draft),f.simulate(draft)])
    assert.equal(first.status,'fulfilled')
    assert.equal(second.status,'rejected')
    const text=id==='muse'?'function carre(n) { return n * n }':'function estPair(n) { return n % 2 === 0 }'
    assert.deepEqual(first.value,{text,connected:false})
    await assert.rejects(f.simulate(draft),refused)
  })

  test('CLI · '+id+' · code de sortie, outils, actions et données supplémentaires refusés',()=>{
    const result={exitCode:0,stderr:'',stdout:id==='muse'?'function carre(n) { return n * n }':
      JSON.stringify({demo:'function estPair(n) { return n % 2 === 0 }'})}
    assert.equal(readCliFixture(id,result).connected,false)
    for(const change of [
      {exitCode:1},{exitCode:'0'},{stderr:'diagnostic-fictif'},{stdout:''},
      {tools:[]},{actions:['write']},{stdout:'donnée-fictive'},
      {stdout:JSON.stringify({demo:result.stdout,tool_calls:[]})},
      {stdout:result.stdout+'\n{"action":"read"}'},{stdout:result.stdout+'\nsecret-fictif'}
    ]){
      assert.throws(()=>readCliFixture(id,{...result,...change}),e=>
        refused.test(e.message) && !/fictif|fictive|tool_calls/.test(e.message))
    }
    assert.throws(()=>readCliFixture(id==='muse'?'gencode':'muse',result),refused)
  })
}

test('CLI · aucune commande, clé, donnée de projet ou option fournie par le client',async t=>{
  const {handle,prepare,simulate}=example(t)
  const data={id:'gencode',simulation:true}
  assert.deepEqual([...cliActions],['cliPrepare','cliSimulate','cliDiscard'])
  for(const action of ['cliInstall','cliLogin','cliRun','cliExec','gsCommit','museCommit']){
    await assert.rejects(handle(action,data),refused)
  }
  for(const value of [null,{},[],{id:'muse'},{...data,simulation:'true'},{...data,simulation:false},
    {...data,id:'router'},{...data,id:'__proto__'},Object.create(data)]){
    await assert.rejects(handle('cliPrepare',value),refused)
  }
  for(const prop of ['env','key','token','login','command','prompt','files','cwd','tool','action','stdout','usd']){
    const extra={[prop]:'valeur-fictive'}
    await assert.rejects(handle('cliPrepare',{...data,...extra}),refused)
    const draft=await prepare('muse')
    await assert.rejects(handle('cliSimulate',{...approved(draft),...extra}),refused)
    await assert.rejects(handle('cliDiscard',{ref:draft.ref,...extra}),refused)
  }
  await assert.rejects(simulate({ref:'inconnu'}),refused)
})

test('CLI · aperçu isolé, remplacé ou annulé, expiration à cinq minutes et fermeture',async t=>{
  const f=example(t)
  const other=cliPreview()
  t.after(other.close)
  const old=await f.prepare('muse')
  const current=await f.prepare('gencode')
  assert.notEqual(current.ref,old.ref)
  await assert.rejects(f.simulate(old),refused)
  await assert.rejects(other.handle('cliSimulate',approved(current)),refused)
  await assert.rejects(f.handle('cliDiscard',{ref:old.ref}),refused)
  assert.equal(await f.handle('cliDiscard',{ref:current.ref}),true)
  await assert.rejects(f.simulate(current),refused)
  const expiring=await f.prepare('muse')
  f.advance(299999)
  assert.equal((await f.simulate(expiring)).connected,false)
  const stale=await f.prepare('gencode')
  f.advance(300000)
  await assert.rejects(f.simulate(stale),refused)
  f.advance(-100)
  await assert.rejects(f.simulate(stale),refused)
  const closed=await f.prepare('muse')
  f.close()
  await assert.rejects(f.simulate(closed),refused)
})
