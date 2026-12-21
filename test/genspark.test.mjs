import test from 'node:test'
import assert from 'node:assert/strict'
import {gensparkLab,gensparkActions,readGenCodeExample} from '../genspark.mjs'

const preview={simulation:true,kind:'router',sample:'studio'}
const confirmed=ref=>({ref,confirmedContent:true,confirmedCost:true})

test('Genspark · quatre exemples hors ligne, aucune génération réelle ni estimation de modèle inventée',async t=>{
  let traffic=0
  t.mock.method(globalThis,'fetch',()=>{traffic++;throw Error('Réseau interdit')})
  const {handle}=gensparkLab()
  assert.deepEqual(gensparkActions,new Set(['gsPreview','gsCommit','gsDiscard']))
  const answers=new Set()
  for(const kind of ['router','gencode'])for(const sample of ['studio','palette']){
    const p=await handle('gsPreview',{simulation:true,kind,sample})
    assert.equal(p.kind,kind)
    assert.equal(p.estimate,null)
    assert.equal(p.usd,0)
    assert.equal(p.minimumCredits,kind==='router'?1:null)
    if(kind==='router')assert.deepEqual(p.request,{method:'POST',path:'/api/v1/chat/completions',
      body:{model:'oscar-fictif',messages:[{role:'user',content:p.prompt}],max_tokens:512}})
    else assert.deepEqual(p.request,{command:'gencode run --format json',prompt:p.prompt})
    p.request.prompt=p.prompt='Modification externe'
    const result=await handle('gsCommit',confirmed(p.ref))
    assert.equal(result.usd,0)
    assert.match(result.text,/fictive/)
    assert.doesNotMatch(result.text,/Modification externe/)
    answers.add(result.text)
  }
  assert.equal(answers.size,4)
  assert.equal(traffic,0)
})

test('Genspark · aucun texte libre, outil, fichier, modèle, compte ou paramètre de transport',async()=>{
  const {handle}=gensparkLab()
  for(const patch of [
    {simulation:false},{simulation:1},{kind:'other'},{kind:'__proto__'},{sample:'constructor'},
    {sample:['studio']},{prompt:'Exemple'},{model:'other'},{path:'/'},{tools:[]},{account:'test'},
    {key:null},{env:{}},{files:[]},{secondBrain:{}},{command:'gencode'},{endpoint:'example.invalid'}
  ])await assert.rejects(handle('gsPreview',{...preview,...patch}),/refusée/)
  for(const name of ['gsConnect','gsRun','gsLogin','gsUpload','gsRequest'])
    await assert.rejects(handle(name,preview),/refusée/)
})

test('GenCode · proposition et contrôle fictifs, sans accès à un dossier ni exécution',async()=>{
  const {handle}=gensparkLab()
  for(const sample of ['studio','palette']){
    const ticket=await handle('gsPreview',{simulation:true,kind:'gencode',sample})
    assert.deepEqual(ticket.request,{command:'gencode run --format json',prompt:ticket.prompt})
    ticket.request.command='autre'
    const {text,usd}=await handle('gsCommit',confirmed(ticket.ref))
    assert.equal(usd,0)
    assert.match(text,/GenCode · Proposition fictive/)
    assert.match(text,sample==='studio'?/grid-template-columns: repeat/:/--fond: #23244A/)
    assert.match(text,/Contrôle suggéré/)
    assert.match(text,/Aucun fichier modifié. Aucun test exécuté par GenCode./)
    await assert.rejects(handle('gsCommit',confirmed(ticket.ref)))
  }
})

test('GenCode · limite et format strict des exemples JSON, diagnostics non divulgués',()=>{
  const good={proposal:'Exemple',review:'Tester'}
  for(const bad of [
    'illisible','null',JSON.stringify([good]),JSON.stringify({...good,command:'autre'}),
    JSON.stringify({...good,review:''}),JSON.stringify({...good,proposal:'a'.repeat(2049)}),
    JSON.stringify({...good,review:'\u202einterdit'}),JSON.stringify({...good,review:{}}),
    ' '.repeat(8192)+JSON.stringify(good)
  ])assert.throws(()=>readGenCodeExample(bad),err=>err.message.includes('refusée')&&!err.message.includes('interdit'))
})

test('Genspark · validation stricte du contenu et du coût pour une exécution unique',async()=>{
  const {handle}=gensparkLab()
  await assert.rejects(handle('gsCommit',confirmed('inventé')))
  const {ref}=await handle('gsPreview',preview)
  for(const patch of [
    {ref:'autre'},{confirmedContent:false},{confirmedCost:false},{confirmedContent:1},
    {confirmedCost:'true'},{sample:'palette'},{request:{}},{usd:0},{prompt:'Autre'}
  ])await assert.rejects(handle('gsCommit',{...confirmed(ref),...patch}))
  const attempts=await Promise.allSettled([handle('gsCommit',confirmed(ref)),handle('gsCommit',confirmed(ref))])
  assert.deepEqual(attempts.map(r=>r.status),['fulfilled','rejected'])
})

test('Genspark · annulation, nouvel aperçu, fermeture et expiration invalident les confirmations',async()=>{
  let now=0
  const {handle,close}=gensparkLab({clock:()=>now})
  const first=await handle('gsPreview',preview)
  const next=await handle('gsPreview',{...preview,kind:'gencode'})
  await assert.rejects(handle('gsCommit',confirmed(first.ref)))
  await assert.rejects(handle('gsDiscard',{ref:first.ref}))
  assert.equal(await handle('gsDiscard',{ref:next.ref}),true)
  await assert.rejects(handle('gsCommit',confirmed(next.ref)))
  const closed=await handle('gsPreview',preview)
  close()
  await assert.rejects(handle('gsCommit',confirmed(closed.ref)))
  const expired=await handle('gsPreview',preview)
  now+=300_000
  await assert.rejects(handle('gsCommit',confirmed(expired.ref)))
  now=0
  await assert.rejects(handle('gsCommit',confirmed(expired.ref)))
})
