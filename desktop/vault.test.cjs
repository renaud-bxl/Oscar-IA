'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const {randomUUID} = require('node:crypto')
const {createVault} = require('./vault.cjs')
const policy = require('./policy.cjs')

// In-memory opaque handles stand in for Electron safeStorage. No real keyring is opened.
async function fixture(t) {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(),'oscar-vault-test-'))
  t.after(() => fs.rm(directory,{recursive:true,force:true}))
  const file = path.join(directory,'oscar-provider-keys.bin')
  const records = new Map(), calls = []
  const storage = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'gnome_libsecret',
    encryptString(text) {
      const id = 'opaque-' + records.size
      records.set(id,text)
      return Buffer.from(id)
    },
    decryptString(buf) {
      const record = records.get(buf.toString())
      if (!record) throw Error('unreadable')
      return record
    }
  }
  const bridge = {async call(action,payload) { calls.push({action,...payload}); return payload.key }}
  const create = (overrides = {}) => createVault({directory,storage,bridge,platform:'linux',...overrides})
  return {directory,file,create,bridge,storage,records,calls}
}

test('Clés · choix explicite, restauration au démarrage, suppression et réponse sans secret', async t => {
  const {create,file,directory,calls} = await fixture(t)
  const first = create()
  await first.restore()
  assert.deepEqual(await first.request('keyStatus'),{enabled:true,ids:[]})
  assert.equal(await first.request('key',{id:'claude',key:'session-only'}),true)
  assert.deepEqual(await fs.readdir(directory),[])
  assert.equal(await first.request('keyStore',{id:'openai',key:'private-value'}),true)
  assert.deepEqual(await first.request('keyStatus'),{enabled:true,ids:['openai']})
  assert.deepEqual(calls.at(-1),{action:'key',id:'openai',key:'private-value'})
  const saved = await fs.readFile(file,'utf8')
  assert.doesNotMatch(saved,/private-value|session-only|openai/)
  if (process.platform !== 'win32') assert.equal((await fs.stat(file)).mode & 0o077,0)
  calls.length = 0
  const next = create()
  assert.equal(await next.restore(),true)
  assert.deepEqual(calls,[{action:'key',id:'openai',key:'private-value'}])
  assert.equal(await next.request('keyForget',{id:'openai'}),true)
  assert.deepEqual(calls.at(-1),{action:'key',id:'openai',key:''})
  const final = create()
  calls.length = 0
  await final.restore()
  assert.deepEqual(calls,[])
  assert.deepEqual(await final.request('keyStatus'),{enabled:true,ids:[]})
})

test('Clés · refus de basic_text, des services inconnus et indisponibles, session éphémère possible', async t => {
  const {create,directory,storage,records,calls} = await fixture(t)
  for (const backend of ['basic_text','unknown','other',null]) {
    const keys = create({storage:{...storage,getSelectedStorageBackend:()=>backend}})
    await keys.restore()
    assert.deepEqual(await keys.request('keyStatus'),{enabled:false,ids:[]})
    await assert.rejects(keys.request('keyStore',{id:'gemini',key:'temp-value'}),/indisponible/)
    await assert.rejects(keys.request('keyForget',{id:'gemini'}),/indisponible/)
  }
  assert.deepEqual(calls,[])
  const keys = create({storage:{...storage,isEncryptionAvailable:()=>false}})
  await keys.restore()
  assert.equal(await keys.request('key',{id:'gemini',key:'temp-value'}),true)
  assert.deepEqual(calls,[{action:'key',id:'gemini',key:'temp-value'}])
  assert.equal(records.size,0)
  assert.deepEqual(await fs.readdir(directory),[])
})

test('Clés · sérialisation des modifications et acceptation des seuls fournisseurs prévus', async t => {
  const {create,storage,calls,directory} = await fixture(t)
  const keys = create({platform:'win32',storage:{...storage,getSelectedStorageBackend:undefined}})
  await keys.restore()
  for (const id of ['oscar','ollama','__proto__','toString','../bad']) {
    await assert.rejects(keys.request('keyStore',{id,key:'temporary'}),/inconnu/)
  }
  for (const key of ['', ' ', '\n', 'x\0y', 'x'.repeat(8193)]) {
    await assert.rejects(keys.request('keyStore',{id:'claude',key}),/invalide/)
  }
  assert.deepEqual(calls,[])
  const ids = ['openai','claude','gemini','mistral','deepseek','lmstudio']
  await Promise.all(ids.map(id=>keys.request('keyStore',{id,key:'value-'+id})))
  await keys.settled()
  assert.deepEqual(await keys.request('keyStatus'),{enabled:true,ids})
  assert.deepEqual(await fs.readdir(directory),['oscar-provider-keys.bin'])
  const next = create({storage:{...storage,getSelectedStorageBackend:()=> 'kwallet6'}})
  calls.length = 0
  await next.restore()
  assert.deepEqual(calls.map(c=>c.id),ids)
})

test('Clés · ancien enregistrement Muse ignoré, intact après modification des autres fournisseurs', async t => {
  const {create,storage,file,calls} = await fixture(t)
  const active = ['openai','claude','gemini','mistral','deepseek','lmstudio']
  const entries = [...active,'muse'].map(id => [id,randomUUID()])
  const original = storage.encryptString(JSON.stringify({version:1,entries}))
  await fs.writeFile(file,original)
  const keys = create()
  assert.equal(await keys.restore(),true)
  assert.deepEqual(calls.map(c=>c.id),active)
  assert.deepEqual(await keys.request('keyStatus'),{enabled:true,ids:active})
  calls.length = 0
  for (const action of ['keyStore','keyForget']) {
    await assert.rejects(keys.request(action,{id:'muse',key:randomUUID()}),/inconnu/)
  }
  assert.deepEqual(calls,[])
  const session=randomUUID()
  assert.equal(await keys.request('key',{id:'muse',key:session}),true)
  assert.equal(await keys.request('key',{id:'muse',key:''}),true)
  assert.ok(calls.length===2 && calls.every(c=>c.id==='muse') && calls[0].key===session && calls[1].key==='')
  assert.deepEqual(await keys.request('keyStatus'),{enabled:true,ids:active})
  calls.length=0
  assert.deepEqual(await fs.readFile(file),original)
  await keys.request('keyStore',{id:'claude',key:randomUUID()})
  await keys.request('keyForget',{id:'gemini'})
  const remaining = active.filter(id=>id!=='gemini')
  assert.deepEqual(await keys.request('keyStatus'),{enabled:true,ids:remaining})
  const saved = JSON.parse(storage.decryptString(await fs.readFile(file)))
  assert.deepEqual(saved.entries.find(([id])=>id==='muse'),entries.at(-1))
  const next = create()
  assert.equal(await next.restore(),true)
  assert.deepEqual(calls.map(c=>c.id),['claude','gemini',...remaining])
})

test('Clés · Genspark Router reste en mémoire et ne touche jamais au coffre', async t=>{
  const {create,file,calls}=await fixture(t)
  const store=create(), id='genspark', key=randomUUID()
  await store.restore()
  assert.equal(await store.request('key',{id,key}),true)
  for(const action of ['keyStore','keyForget'])await assert.rejects(store.request(action,{id,key}),/inconnu/)
  assert.equal(await store.request('key',{id,key:''}),true)
  assert.ok(calls.length===2 && calls.every(c=>c.id===id) && calls[0].key===key && calls[1].key==='')
  assert.deepEqual((await store.request('keyStatus')).ids,[])
  await assert.rejects(fs.stat(file),{code:'ENOENT'})
})

test('Clés · un moteur occupé conserve le fichier précédent et les erreurs restent génériques', async t => {
  const {create,bridge,file,directory} = await fixture(t)
  const keys = create()
  await keys.restore()
  await keys.request('keyStore',{id:'mistral',key:'original'})
  const initial = await fs.readFile(file)
  bridge.call = async (action,{key}) => { throw Error('sensitive: '+key) }
  await assert.rejects(keys.request('keyStore',{id:'mistral',key:'secret-new'}),error=>{
    assert.doesNotMatch(error.message,/sensitive|secret-new/)
    return true
  })
  assert.deepEqual(await fs.readFile(file),initial)
  assert.deepEqual(await fs.readdir(directory),['oscar-provider-keys.bin'])
  assert.deepEqual(await keys.request('keyStatus'),{enabled:true,ids:['mistral']})
})

test('Clés · un fichier illisible ou modifié hors de l’application reste intact', async t => {
  const {create,file,calls} = await fixture(t)
  const keys = create()
  await keys.restore()
  await fs.writeFile(file,'foreign')
  await assert.rejects(keys.request('keyStore',{id:'claude',key:'private'}))
  const next = create()
  assert.equal(await next.restore(),false)
  assert.deepEqual(await next.request('keyStatus'),{enabled:false,ids:[]})
  await assert.rejects(next.request('keyStore',{id:'claude',key:'private'}))
  assert.equal(await fs.readFile(file,'utf8'),'foreign')
  assert.deepEqual(calls,[])
})

test('Clés · le canal IPC accepte les actions prévues sans autoriser la lecture des clés', () => {
  for (const action of ['keyStore','keyForget','keyStatus','vault','planReply']) policy.validate(action,{})
  for (const action of ['keyRead','keyExport','keyList']) assert.throws(()=>policy.validate(action,{}))
  assert.ok(require('./package.json').build.files.includes('vault.cjs'))
})
