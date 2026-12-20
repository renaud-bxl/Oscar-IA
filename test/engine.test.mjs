import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import net from 'node:net'
import cp from 'node:child_process'
import { EventEmitter } from 'node:events'
import { setTimeout as sleep } from 'node:timers/promises'

// Minimal GGUF envelope for inventory tests only, without inference weights.
const gguf = Buffer.alloc(512)
gguf.write('GGUF')
gguf.writeUInt32LE(3, 4)
gguf.writeBigUInt64LE(1n, 8)
gguf.writeBigUInt64LE(1n, 16)
gguf.writeBigUInt64LE(20n, 24)
gguf.write('general.architecture', 32)

async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'oscar-engine-'))
  const env = {
    HOME: root, USERPROFILE: root, OSCAR_HOME: path.join(root, '.oscar-ia'),
    XDG_CACHE_HOME: path.join(root, '.cache'), HF_HUB_CACHE: path.join(root, 'hf'),
    OLLAMA_MODELS: path.join(root, '.ollama', 'models'), LLAMA_CACHE: path.join(root, 'llama-cache'),
    OSCAR_LLAMA_SERVER: process.execPath, OSCAR_LLAMA_COMPLETION: process.execPath, OSCAR_CPU_ONLY: '0',
    OSCAR_LLAMAPORT: '', OSCAR_LLAMAMODEL: '', OSCAR_LLAMATOKEN: ''
  }
  const old = Object.fromEntries(Object.keys(env).map(key => [key, process.env[key]]))
  Object.assign(process.env, env)
  t.mock.method(os, 'homedir', () => root)
  const engine = await import('../engine.mjs?' + encodeURIComponent(root))
  const file = path.join(root, 'Modèle local.gguf')
  await fs.writeFile(file, gguf)
  t.after(async () => {
    await engine.stopModel()
    for (const [k,v] of Object.entries(old)) {
      if (v == null) delete process.env[k]
      else process.env[k] = v
    }
    await fs.rm(root, { recursive: true, force: true })
  })
  return { ...engine, file, root, env }
}

test('OSCAR Local · ajout atomique, refus des fichiers invalides et inventaire sans doublons', async t => {
  const { hardware, registerModel, startModel, root, file, env } = await fixture(t)
  const broken = path.join(root, 'faux.gguf')
  await fs.writeFile(broken, Buffer.alloc(1024))
  await assert.rejects(registerModel('relatif.gguf'), /absolu/)
  await assert.rejects(registerModel(broken), /GGUF/)
  await assert.rejects(registerModel(path.join(root, 'mmproj-test.gguf')), /complet/)
  await assert.rejects(startModel(file), /absent/)
  await Promise.all([registerModel(file), registerModel(file)])
  const registry = path.join(env.OSCAR_HOME, 'models', 'registry.json')
  assert.deepEqual(JSON.parse(await fs.readFile(registry, 'utf8')), [file])
  const h = await hardware()
  assert.equal(h.server, true)
  assert.ok(h.ram > 0 && h.free >= 0)
  assert.equal(h.models.length, 1)
  assert.equal(h.models[0].name, 'Modèle local')
  assert.equal(h.models[0].estimate, 1.5)
  assert.ok(['good', 'tight', 'bad', 'unknown'].includes(h.models[0].fit))
  await fs.writeFile(file, 'GGUF')
  assert.deepEqual((await hardware()).models, [])
  await assert.rejects(startModel(file), /absent/)
})

test('OSCAR Local · détection des fichiers et des couches Ollama complètes', async t => {
  const { env, hardware } = await fixture(t)
  const manifest = path.join(env.OLLAMA_MODELS, 'manifests', 'registry', 'org', 'qwen')
  const blobs = path.join(env.OLLAMA_MODELS, 'blobs')
  const folder = path.join(env.OSCAR_HOME, 'models')
  await Promise.all([manifest, blobs, folder].map(dir => fs.mkdir(dir, { recursive: true })))
  const digest = 'sha256:' + 'a'.repeat(64)
  await fs.writeFile(path.join(blobs, digest.replace(':', '-')), gguf)
  for (const [tag, kind, size] of [['8b','model',512],['vision','projector',512],['2b','tensor',512],['3b','model',4096]]) {
    const layers = [{ digest, mediaType: 'application/vnd.ollama.image.' + kind, size }]
    await fs.writeFile(path.join(manifest, tag), JSON.stringify({ layers }))
  }
  await fs.writeFile(path.join(folder, 'mon-modele.gguf'), gguf)
  await fs.writeFile(path.join(folder, 'split-00001-of-00002.gguf'), gguf)
  assert.deepEqual((await hardware()).models.map(m => m.name), ['mon-modele','qwen:8b'])
})

function fakeServer(t, ready = true) {
  const child = Object.assign(new EventEmitter(), { stderr: new EventEmitter() })
  const captured = {}
  child.kill = signal => { captured.termination = signal; child.emit('exit', 0) }
  t.mock.method(net, 'createServer', () => Object.assign(new EventEmitter(), {
    listen(p, host, cb) { captured.bind = [p, host]; cb() },
    address() { return { port: 43210 } },
    close(cb) { cb() }
  }))
  t.mock.method(cp, 'spawn', (file, args, options) => {
    Object.assign(captured, {file, args, options})
    return child
  })
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    captured.url = url
    captured.authorization = opts.headers.Authorization
    if (!ready) return new Response('loading', {status:503})
    return Response.json(url.endsWith('/health') ? { status:'ok' } : { data:[{ id:'Modèle local' }] })
  })
  return { captured, child }
}

test('OSCAR Local · serveur simulé sur 127.0.0.1, authentification, arrêt et nettoyage', async t => {
  const { registerModel, file, startModel, hardware, stopModel } = await fixture(t)
  const { captured } = fakeServer(t)
  await registerModel(file)
  await startModel(file)
  assert.deepEqual(captured.bind, [0,'127.0.0.1'])
  assert.equal(captured.url, 'http://127.0.0.1:43210/v1/models')
  assert.equal(captured.args[captured.args.indexOf('--host')+1], '127.0.0.1')
  assert.ok(captured.args.includes('--offline'))
  assert.ok(!captured.args.includes(process.env.OSCAR_LLAMATOKEN))
  assert.equal(captured.authorization, 'Bearer ' + captured.options.env.LLAMA_API_KEY)
  assert.equal(process.env.OSCAR_LLAMATOKEN.length, 64)
  assert.equal(process.env.OSCAR_LLAMAPORT, '43210')
  assert.equal((await hardware()).active, 'Modèle local')
  await stopModel()
  assert.equal(captured.termination, 'SIGTERM')
  assert.equal(process.env.OSCAR_LLAMATOKEN, undefined)
  assert.equal(process.env.OSCAR_LLAMAPORT, undefined)
  assert.equal(process.env.OSCAR_LLAMAMODEL, undefined)
})

test('OSCAR Local · annulation pendant le démarrage', async t => {
  const { registerModel, file, startModel, stopModel } = await fixture(t)
  await registerModel(file)
  const { captured } = fakeServer(t, false)
  const loading = startModel(file)
  await assert.rejects(startModel(file), /déjà/)
  for (let i=0; !captured.url && i<250; i++) await sleep(20)
  assert.ok(captured.url)
  const rejected = assert.rejects(loading, /annulé/)
  await stopModel()
  await rejected
  assert.equal(captured.termination, 'SIGTERM')
  assert.equal(process.env.OSCAR_LLAMAPORT, undefined)
})

test('OSCAR Local · activation CPU sans socket, refus d’un autre modèle, annulation', async t => {
  const { registerModel, file, startModel, hardware, completeLocal, stopModel } = await fixture(t)
  t.mock.method(net, 'createServer', () => Object.assign(new EventEmitter(), {
    listen() { this.emit('error', Object.assign(new Error('EPERM'), { code:'EPERM' })) }
  }))
  await registerModel(file)
  await startModel(file)
  assert.equal((await hardware()).backend, 'llama-completion')
  assert.equal(process.env.OSCAR_LLAMAMODEL, 'Modèle local')
  assert.equal(process.env.OSCAR_LLAMAPORT, undefined)
  await assert.rejects(completeLocal({model:'inconnu'}), /pas actif/)
  await assert.rejects(completeLocal({model:'Modèle local',prompt:'ok',signal:AbortSignal.abort()}), /aborted/i)
  await stopModel()
  assert.equal(process.env.OSCAR_LLAMAMODEL, undefined)
})

test('Une bibliothèque inaccessible ne masque pas les modèles des autres sources',async t=>{
  const {hardware,env,file,registerModel}=await fixture(t)
  await registerModel(file)
  const readdir=fs.readdir.bind(fs)
  t.mock.method(fs,'readdir',(root,...options)=>root===env.HF_HUB_CACHE?new Promise(()=>{}):readdir(root,...options))
  const result=await hardware()
  assert.equal(result.partial,true)
  assert.deepEqual(result.models.map(m=>m.path),[file])
})

test('Une bibliothèque GGUF sélectionnée est limitée à la session',async t=>{
  const {root,selectModelFolder,hardware,file}=await fixture(t)
  const selected=path.join(root,'model library')
  await fs.mkdir(selected)
  await fs.copyFile(file,path.join(selected,'Example.gguf'))
  assert.equal((await hardware()).models.length,0)
  await assert.rejects(selectModelFolder(root))
  await assert.rejects(selectModelFolder(file))
  await selectModelFolder(selected)
  assert.deepEqual((await hardware()).models.map(m=>m.name),['Example'])
  const fresh=await import('../engine.mjs?fresh-folder')
  assert.equal((await fresh.hardware()).models.length,0)
})

test('Bibliothèque liée à un disque externe · aucun accès avant sélection sur Mac',async t=>{
  const {root,hardware}=await fixture(t)
  const link=path.join(root,'.lmstudio')
  await fs.symlink('/Volumes/Example/catalog',link)
  const old=process.env.OSCAR_MAC_DESKTOP
  process.env.OSCAR_MAC_DESKTOP='1'
  t.after(()=>{if(old==null)delete process.env.OSCAR_MAC_DESKTOP;else process.env.OSCAR_MAC_DESKTOP=old})
  const visited=[]
  const readdir=fs.readdir.bind(fs)
  t.mock.method(fs,'readdir',(root,...options)=>{visited.push(root);return readdir(root,...options)})
  const result=await hardware()
  assert.ok(result.external.includes('/Volumes/Example/catalog/models'))
  assert.equal(visited.includes(path.join(link,'models')),false)
})
