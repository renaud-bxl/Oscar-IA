'use strict'
const test = require('node:test')
const assert = require('node:assert/strict')
const {EventEmitter} = require('node:events')
const os = require('node:os')
const path = require('node:path')
const fs = require('node:fs/promises')
const policy = require('./policy.cjs')
const {launch} = require('./transport.cjs')
const {stage} = require('./stage.cjs')

const root = path.resolve(__dirname, '..')
async function temp(t) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'oscar-desktop-'))
  t.after(() => fs.rm(dir, {recursive:true,force:true}))
  return dir
}

test('Bureau · seules les ressources locales explicitement autorisées sont servies', async () => {
  const url = policy.entry
  const page = await policy.serve(root, {method:'GET', url})
  assert.equal(page.status, 200)
  assert.match(page.headers.get('Content-Security-Policy'), /connect-src 'none'/)
  assert.match(await page.text(), /<!doctype html>/i)
  for (const url of ['oscar-ui://app/../bridge.mjs','oscar-ui://app/%2E%2E/bridge.mjs','file:///etc/hosts','https://example.test/']) {
    assert.equal((await policy.serve(root, {method:'GET', url})).status,403)
  }
  assert.equal((await policy.serve(root, {method:'POST', url})).status,403)
})

test('Bureau · fenêtre principale, actions et taille des demandes vérifiées', () => {
  const mainFrame = {url:policy.entry}, webContents = {mainFrame}
  const window = {webContents, isDestroyed:() => false}
  assert.equal(policy.trusted({sender:webContents, senderFrame:mainFrame},window),true)
  assert.equal(policy.trusted({sender:webContents, senderFrame:{url:policy.entry}},window),false)
  assert.equal(policy.trusted({sender:{}, senderFrame:mainFrame},window),false)
  mainFrame.url = 'https://example.test/'
  assert.equal(policy.trusted({sender:webContents, senderFrame:mainFrame},window),false)
  policy.validate('init', {})
  for (const op of ['eval','openExternal','observe','perform','windows','__proto__']) {
    assert.throws(() => policy.validate(op, {}), /inconnue/)
  }
  assert.throws(() => policy.validate('create',{text:'x'.repeat(1_000_000)}), /volumineuse/)
})

test('Bureau · fenêtres externes, navigation et contenus intégrés bloqués', () => {
  const contents = new EventEmitter()
  let open
  contents.setWindowOpenHandler = fn => { open = fn }
  policy.secureContents(contents)
  assert.equal(open().action, 'deny')
  for (const event of ['will-navigate','will-frame-navigate','will-redirect','will-attach-webview']) {
    let blocked = false
    contents.emit(event,{preventDefault:() => {blocked = true}})
    assert.equal(blocked,true)
  }
})

test('Bureau · requêtes simultanées et arrêt du véritable moteur par ses flux Node', async t => {
  const dir = await temp(t)
  const before = {HOME:process.env.HOME, USERPROFILE:process.env.USERPROFILE}
  process.env.HOME = dir
  process.env.USERPROFILE = dir
  let bridge
  try { bridge = launch(root) } finally {
    for (const [k,v] of Object.entries(before)) {
      if (v == null) delete process.env[k]
      else process.env[k] = v
    }
  }
  try {
    const [state, rejected] = await Promise.all([
      bridge.call('init'), assert.rejects(bridge.call('get', {id:'inconnu'}), /introuvable/)
    ])
    assert.deepEqual(state.projects, [])
    assert.equal(rejected, undefined)
    const p = await bridge.call('create', {name:'Équipe',folder:dir,demo:true})
    assert.equal((await bridge.call('get', {id:p.id})).name,'Équipe')
  } finally { await bridge.close() }
  await assert.rejects(bridge.call('init'), /arrêté/)
})

test('Bureau · aucune variable Muse héritée par le pont simulé', async t => {
  const dir = await temp(t)
  await fs.writeFile(path.join(dir,'bridge.mjs'),`
    process.stdin.once('data', data => {
      const {id} = JSON.parse(data)
      const value = Object.keys(process.env).some(k => k.toUpperCase() === 'MODEL_API_KEY')
      console.log(JSON.stringify({id,value}))
    })
  `)
  const previous = process.env.MODEL_API_KEY
  process.env.MODEL_API_KEY = require('node:crypto').randomUUID()
  let bridge
  try { bridge = launch(dir) } finally {
    if (previous === undefined) delete process.env.MODEL_API_KEY
    else process.env.MODEL_API_KEY = previous
  }
  try {
    assert.equal(await bridge.call('check'),false)
  } finally { await bridge.close() }
})

test('Bureau · copie limitée aux modules et à l’interface dans les ressources livrées', async t => {
  const dir = await temp(t)
  const dest = path.join(dir,'bundle')
  await fs.mkdir(path.join(dir,'public'))
  await fs.writeFile(path.join(dir,'bridge.mjs'), '// hub')
  await fs.writeFile(path.join(dir,'.env'), 'exemple')
  await fs.writeFile(path.join(dir,'public','index.html'), '<script src="app.js"></script>')
  await fs.writeFile(path.join(dir,'public','app.js'), 'window.oscarDesktop("init")')
  await fs.writeFile(path.join(dir,'public','note.txt'), 'privé')
  await stage(dir,dest)
  assert.deepEqual((await fs.readdir(dest)).sort(),['bridge.mjs','public'])
  assert.deepEqual((await fs.readdir(path.join(dest,'public'))).sort(),['app.js','index.html'])
})
