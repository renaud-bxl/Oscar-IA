import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {catalog, source, createStore} from '../store.mjs'

const bytes = Buffer.alloc(512, 97)
bytes.write('GGUF')
bytes.writeUInt32LE(3,4)
const digest = createHash('sha256').update(bytes).digest('hex')
const entry = {id:'sample', name:'Échantillon', repo:'Qwen/Sample', file:'test-Q4_K_M.gguf',
  bytes:bytes.length, sha256:digest, license:'test', params:'1B',usage:'code'}
const sha = 'a'.repeat(40)
const pointer = (hash=digest) => new Response('version https://git-lfs.github.com/spec/v1\noid sha256:' +
  hash + '\nsize ' + bytes.length + '\n', {headers:{'x-repo-commit':sha}})
const raw = 'https://huggingface.co/' + entry.repo + '/raw/main/' + entry.file
const resolved = 'https://huggingface.co/' + entry.repo + '/resolve/' + sha + '/' + entry.file
const cdn = 'https://cas-bridge.xethub.hf.co/xet-bridge-us/fixture?temporary=private'

async function fixture(t, data, options={}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'oscar-models-'))
  t.after(() => fs.rm(dir, {recursive:true,force:true}))
  const calls = []
  const fetcher = async (url, opts) => {
    calls.push({url,opts})
    if (url === raw) return pointer()
    return data(url,opts)
  }
  const store = createStore({dir, entries:[entry],fetcher,...options})
  return {...store,dir,calls,target:path.join(dir,entry.file)}
}

test('Catalogue · aucun accès réseau pour les fiches et les estimations de mémoire', () => {
  const all = catalog({ram:8,free:4,models:[{path:path.join('models','Qwen3-0.6B-Q4_K_M.gguf'),size:0.37}]})
  assert.ok(all.length >= 8)
  assert.equal(new Set(all.map(m=>m.id)).size,all.length)
  assert.deepEqual(new Set(all.map(m=>m.usage)), new Set(['general','code','reasoning']))
  assert.deepEqual(new Set(all.map(m=>m.fit)), new Set(['good','tight','bad']))
  assert.equal(all.filter(m=>m.installed).length,1)
  for (const m of all) {
    assert.match(m.file, /Q4_K_M\.gguf$/i)
    assert.equal(source(m.id), 'https://huggingface.co/' + m.repo)
    assert.ok(m.estimate > m.size)
  }
  assert.throws(() => source('../invalid'), /inconnu/)
  for (const file of ['../test.gguf','aux.gguf','x/other.gguf','test.txt']) {
    assert.throws(() => createStore({entries:[{...entry,file}]}), /incorrecte/)
  }
})

test('Catalogue · pointeur LFS et redirection HTTPS, flux, progression et publication atomique', async t => {
  let stream
  const body = new ReadableStream({start(s){stream=s}})
  const s = await fixture(t, url => url === resolved ? Response.redirect(cdn,302) : new Response(body))
  assert.equal(s.progress().status,'idle')
  assert.equal(s.download('sample').status,'downloading')
  assert.throws(()=>s.download('sample'),/déjà/)
  stream.enqueue(bytes.subarray(0,128))
  for (let i=0;i<200 && s.progress().received<128;i++) await new Promise(resolve=>setTimeout(resolve,5))
  assert.equal(s.progress().received,128)
  await assert.rejects(fs.stat(s.target),{code:'ENOENT'})
  stream.enqueue(bytes.subarray(128))
  stream.close()
  assert.deepEqual(await s.settled(),{id:'sample',status:'done',received:512,total:512,error:''})
  assert.deepEqual(s.calls.map(c=>c.url),[raw,resolved,cdn])
  for (const {opts} of s.calls) {
    assert.equal(opts.redirect,'manual')
    assert.equal(opts.credentials,'omit')
    assert.equal(opts.headers.Authorization,undefined)
  }
  assert.deepEqual(await fs.readFile(s.target),bytes)
  assert.deepEqual(await fs.readdir(s.dir),[entry.file])
  s.download('sample')
  assert.match((await s.settled()).error,/déjà/)
  assert.equal(s.calls.length,3)
})

test('Catalogue · refus des redirections externes, des ports alternatifs et de HTTP', async t => {
  for (const site of ['http://huggingface.co','https://huggingface.co.example.org','https://user@huggingface.co','https://huggingface.co:8443']) {
    const s = await fixture(t, () => Response.redirect(site))
    s.download('sample')
    assert.match((await s.settled()).error,/non autorisée/)
    assert.equal(s.calls.length,2)
    assert.deepEqual(await fs.readdir(s.dir),[])
  }
})

test('Catalogue · rejet du manque d’espace, d’un pointeur changé et des contenus altérés', async t => {
  const noSpace = await fixture(t, ()=>{}, {diskFree:async()=>100})
  noSpace.download('sample')
  assert.match((await noSpace.settled()).error,/disque/)
  assert.equal(noSpace.calls.length,0)
  const badPointer = await fixture(t, ()=>{}, {fetcher:async()=>pointer('a'.repeat(64))})
  badPointer.download('sample')
  assert.match((await badPointer.settled()).error,/SHA-256/)
  for (const body of [Buffer.alloc(512),Buffer.alloc(513)]) {
    const s = await fixture(t,()=>new Response(body))
    s.download('sample')
    assert.equal((await s.settled()).status,'error')
    assert.deepEqual(await fs.readdir(s.dir),[])
  }
})

test('Catalogue · reprise après interruption, y compris si le serveur ignore Range', async t => {
  for (const resume of [true,false]) {
    let count = 0, range
    const s = await fixture(t, (url,opts) => {
      if (!count++) return new Response(bytes.subarray(0,64))
      range = opts.headers.Range
      return resume ? new Response(bytes.subarray(64), {status:206,headers:{'Content-Range':'bytes 64-511/512'}})
        : new Response(bytes)
    })
    s.download('sample')
    assert.equal((await s.settled()).status,'error')
    assert.match((await fs.readdir(s.dir))[0],/\.part$/)
    s.download('sample')
    assert.equal((await s.settled()).status,'done')
    assert.equal(range,'bytes=64-')
    assert.deepEqual(await fs.readFile(s.target),bytes)
    assert.deepEqual(await fs.readdir(s.dir),[entry.file])
  }
})

test('Catalogue · annulation et refus de remplacer un fichier apparu pendant le transfert', async t => {
  let started
  const launching = new Promise(resolve=>{started=resolve})
  const s = await fixture(t,(url,opts) => new Promise((resolve,reject) => {
    opts.signal.addEventListener('abort',()=>reject(opts.signal.reason),{once:true})
    started()
  }))
  s.download('sample')
  await launching
  assert.equal(s.cancelDownload().status,'cancelled')
  assert.equal((await s.settled()).status,'cancelled')
  assert.deepEqual(await fs.readdir(s.dir),[])
  const other = await fixture(t,async () => {
    await fs.writeFile(other.target,'contenu préexistant')
    return new Response(bytes)
  })
  other.download('sample')
  assert.equal((await other.settled()).status,'error')
  assert.equal(await fs.readFile(other.target,'utf8'),'contenu préexistant')
})
