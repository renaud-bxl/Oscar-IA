// OSCAR Local. No daemon is started by discovery or registration.
import os from 'node:os'
import path from 'node:path'
import fs from 'node:fs/promises'
import net from 'node:net'
import cp from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { promisify } from 'node:util'
import { setTimeout as sleep } from 'node:timers/promises'

const GiB = 1024 ** 3
const round = x => Math.round(x * 100) / 100
const win = process.platform === 'win32'
const mac = process.platform === 'darwin'
const home = os.homedir()
const folder = path.join(process.env.OSCAR_HOME || path.join(home, '.oscar-ia'), 'models')
const registry = path.join(folder, 'registry.json')
const ignored = /(?:^|[-_.])(mmproj|projector|adapter|lora|vocab)(?:[-_.]|$)|-\d{5}-of-\d{5}\.gguf$/i
const run = promisify(cp.execFile)
let current, loading, saving = Promise.resolve()

async function binary(command = 'llama-server') {
  const exe = win ? command + '.exe' : command
  const override = command === 'llama-server' ? process.env.OSCAR_LLAMA_SERVER : process.env.OSCAR_LLAMA_COMPLETION
  const local = process.env.LOCALAPPDATA
  const dirs = [...(process.env.PATH || '').split(path.delimiter),
    '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', path.join(home, '.local', 'bin')]
  if (win && local) dirs.push(path.join(local, 'Microsoft', 'WinGet', 'Links'), path.join(local, 'Programs', 'llama.cpp'))
  const files = override
    ? [override]
    : dirs.filter(d => path.isAbsolute(d) && d !== process.cwd()).map(d => path.join(d, exe))
  for (const file of files) {
    if (!path.isAbsolute(file) || (win && !/\.exe$/i.test(file))) continue
    try {
      if (!(await fs.stat(file)).isFile()) continue
      await fs.access(file, fs.constants.X_OK)
      return file
    } catch { /* Try the next installation. */ }
  }
  return null
}

async function detectBackend() {
  const server = process.env.OSCAR_CPU_ONLY !== '1' && await binary()
  if (server) return { type: 'llama-server', executable: server }
  const standalone = await binary('llama-completion')
  return standalone ? { type: 'llama-completion', executable: standalone } : null
}

// Keep project secrets, API keys and inherited LLAMA_ARG_* options out of child processes.
function childEnv() {
  return Object.fromEntries(Object.entries(process.env).filter(([name]) =>
    /^(path|home|userprofile|systemroot|windir|temp|tmp|tmpdir|localappdata|appdata|lang|ld_library_path|dyld_library_path|cuda_visible_devices|rocr_visible_devices|xdg_runtime_dir)$/i.test(name)))
}

async function probe(command, args) {
  try {
    return (await run(command, args, { env: childEnv(), timeout: 3500, windowsHide: true })).stdout.trim()
  } catch { return '' }
}

let videoPromise
async function video(cpu) {
  if (mac) {
    // Apple silicon shares RAM with the GPU. Querying the entire display
    // stack in system_profiler can stall on unavailable external displays.
    if (process.arch === 'arm64') return {gpu:cpu+' · mémoire unifiée', vram:null}
    const report = await probe('/usr/sbin/system_profiler', ['SPDisplaysDataType', '-json'])
    let devices = []
    try { devices = JSON.parse(report).SPDisplaysDataType || [] } catch {}
    const gpu = devices.map(d => (d.sppci_model || d._name) +
      (d.spdisplays_metal ? ' · Metal' : '')).join(', ')
    return { gpu: gpu || (process.arch === 'arm64' ? cpu + ' · mémoire unifiée' : 'Non identifié'), vram: null }
  }
  const csv = await probe('nvidia-smi', ['--query-gpu=name,memory.total', '--format=csv,noheader,nounits'])
  const cards = csv.split(/\r?\n/).map(line => line.match(/^(.+),\s*(\d+)$/)).filter(Boolean)
  if (cards.length) return {
    gpu: cards.map(c => c[1]).join(', '),
    vram: round(Math.max(...cards.map(c => Number(c[2]))) / 1024)
  }
  const names = win
    ? await probe('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', '(Get-CimInstance Win32_VideoController).Name'])
    : (await probe('lspci', [])).split('\n').filter(l => /VGA compatible controller|3D controller|Display controller/i.test(l))
        .map(l => l.split(': ').slice(1).join(': ')).join(', ')
  return { gpu: names.replace(/[\r\n]+/g, ', ') || 'Non identifié', vram: null }
}

async function available() {
  if (mac) {
    // os.freemem() can be only a few MB on a healthy Mac. Estimate recyclable cache.
    const stats = await probe('/usr/bin/vm_stat', [])
    const pages = Number(stats.match(/page size of (\d+)/)?.[1])
    const count = key => Number(stats.match(new RegExp(key + ':\\s*(\\d+)'))?.[1])
    const bytes = pages * (count('Pages free') + Math.min(count('Pages inactive'), count('File-backed pages')))
    if (bytes > 0) return Math.min(bytes, os.totalmem())
  }
  if (process.platform === 'linux') {
    const info = await fs.readFile('/proc/meminfo', 'utf8').catch(() => '')
    const bytes = Number(info.match(/MemAvailable:\s*(\d+)/)?.[1]) * 1024
    if (bytes > 0) return Math.min(bytes, os.totalmem())
  }
  return os.freemem()
}

async function smallJSON(file, limit) {
  const st = await fs.lstat(file)
  if (!st.isFile() || st.size > limit) throw new Error('Fichier d’index illisible ou trop volumineux.')
  return JSON.parse(await fs.readFile(file, 'utf8'))
}

async function registered() {
  try {
    const entries = await smallJSON(registry, 1024 ** 2)
    if (!Array.isArray(entries) || !entries.every(f => typeof f === 'string' && path.isAbsolute(f) && /\.gguf$/i.test(f))) {
      throw new Error('Index de modèles invalide.')
    }
    return entries
  } catch (e) {
    if (e.code === 'ENOENT') return []
    throw new Error('Impossible de lire l’index de modèles « ' + registry + ' ».')
  }
}

// Bounded tree walk. Do not recurse into symlinked directories.
async function* files(root, depth = 7, budget = { left: 12000 }) {
  const list = await fs.readdir(root, { withFileTypes: true }).catch(() => [])
  for (const entry of list) {
    if (--budget.left < 0) return
    const file = path.join(root, entry.name)
    if (entry.isDirectory()) {
      if (depth && entry.name !== 'blobs' && entry.name !== '.git') yield* files(file, depth - 1, budget)
    } else if (entry.isFile() || entry.isSymbolicLink()) yield file
  }
}

async function* manualModels() {
  for (const file of await registered().catch(() => [])) yield { file }
}

const sessionFolders=new Set()

// Inspect the symlink itself without touching a sleeping volume. The native
// picker lets the user choose the exact model folder to scan for this session.
export async function externalModelFolder(root) {
  if (process.env.OSCAR_MAC_DESKTOP!=='1') return null
  const resolved=path.resolve(root)
  if(resolved.startsWith('/Volumes/'))return resolved
  const relative=path.relative(home,resolved)
  if(relative.startsWith('..')||path.isAbsolute(relative))return null
  const parts=relative.split(path.sep)
  let base=home
  for(let i=0;i<parts.length;i++){
    const link=path.join(base,parts[i])
    const info=await fs.lstat(link).catch(()=>null)
    if(!info)return null
    if(info.isSymbolicLink()){
      const target=await fs.readlink(link).catch(()=>null)
      if(!target)return null
      base=path.resolve(base,target)
      if(base.startsWith('/Volumes/'))return path.join(base,...parts.slice(i+1))
    }else base=link
  }
  return null
}

export async function selectModelFolder(value){
  if(typeof value!=='string'||!path.isAbsolute(value)||value.length>4096)throw Error('Dossier invalide.')
  const selected=await fs.realpath(value)
  if(selected===await fs.realpath(home)||selected===path.parse(selected).root||/^\/Volumes\/[^/]+\/?$/.test(selected)||
     !(await fs.stat(selected)).isDirectory())throw Error('Sélectionne le dossier des modèles.')
  if(sessionFolders.size>=8&&!sessionFolders.has(selected))throw Error('Huit dossiers maximum par session.')
  sessionFolders.add(selected)
}

async function* folderModels(root,external,ollama=false) {
  const target=await externalModelFolder(root)
  if(target){
    if(!sessionFolders.has(target))external.add(target)
    return
  }
  if(ollama)yield* ollamaModels(root)
  else yield* scannedModels(root)
}
async function* scannedModels(root) {
  for await (const file of files(root)) {
    if (/\.gguf$/i.test(file)) yield { file }
  }
}

function modelSources(external) {
  const cache = process.env.XDG_CACHE_HOME || path.join(home, '.cache')
  const hf = process.env.HF_HOME || path.join(cache, 'huggingface')
  const roots = [folder, path.join(home, '.lmstudio', 'models'), path.join(cache, 'lm-studio', 'models'),
    process.env.LLAMA_CACHE || path.join(cache, 'llama.cpp'), process.env.HF_HUB_CACHE || path.join(hf, 'hub')]
  if (mac) roots.push(path.join(home, 'Library', 'Caches', 'llama.cpp'))
  if (win && process.env.LOCALAPPDATA) roots.push(path.join(process.env.LOCALAPPDATA, 'llama.cpp'))
  const store=process.env.OLLAMA_MODELS || path.join(home,'.ollama','models')
  const sources=[manualModels(),folderModels(store,external,true)]
  for(const root of new Set(roots))if(path.isAbsolute(root))sources.push(folderModels(root,external))
  for(const root of sessionFolders)sources.push(ollamaModels(root),scannedModels(root))
  return sources
}

async function* ollamaModels(store) {
  // Ollama sometimes stores a complete, reusable GGUF model as a single layer.
  // Never treat split tensors, vision projectors or downloads in progress as models.
  if (!path.isAbsolute(store)) return
  for await (const manifest of files(path.join(store, 'manifests'), 5)) {
    const info = await smallJSON(manifest, 1024 ** 2).catch(() => null)
    if (!Array.isArray(info?.layers)) continue
    const main = info.layers.filter(l => l?.mediaType === 'application/vnd.ollama.image.model')
    if (main.length !== 1 || !/^sha256:[a-f0-9]{64}$/.test(main[0].digest)) continue
    yield {
      file: path.join(store, 'blobs', main[0].digest.replace(':', '-')),
      name: path.basename(path.dirname(manifest)) + ':' + path.basename(manifest),
      expected: main[0].size
    }
  }
}

async function inspect({ file, name, expected }) {
  if (!name && (!/\.gguf$/i.test(file) || ignored.test(path.basename(file)))) {
    throw new Error('Sélectionne un modèle GGUF complet, en un seul fichier .gguf.')
  }
  const canonical = await fs.realpath(file)
  if (!(await fs.stat(canonical)).isFile()) throw new Error('Le chemin ne désigne pas un fichier.')
  const handle = await fs.open(canonical, 'r')
  try {
    const { size } = await handle.stat()
    const buf = Buffer.alloc(40)
    const { bytesRead } = await handle.read(buf, 0, buf.length, 0)
    const tensors = Number(buf.readBigUInt64LE(8))
    const pairs = Number(buf.readBigUInt64LE(16))
    const keyLength = Number(buf.readBigUInt64LE(24))
    if (bytesRead !== buf.length || buf.toString('latin1', 0, 4) !== 'GGUF' ||
      ![2, 3].includes(buf.readUInt32LE(4)) || !tensors || !pairs || !keyLength ||
      keyLength > 65535 || 24 + pairs * 13 + tensors * 32 + keyLength > size ||
      (expected !== undefined && expected !== size)) {
      throw new Error('En-tête GGUF invalide, fichier tronqué ou version incompatible.')
    }
    return { path: file, canonical, size, name: (name || path.basename(file).slice(0, -5))
      .replace(/[,\x00-\x1f]/g, '_').slice(0, 150) || 'OSCAR' }
  } finally { await handle.close() }
}

export function registerModel(file) {
  const job = saving.then(async () => {
    if (typeof file !== 'string' || !path.isAbsolute(file)) throw new Error('Un chemin absolu vers un fichier GGUF est requis.')
    const entry = path.normalize(file)
    await inspect({ file: entry })
    const entries = await registered()
    if (entries.includes(entry)) return
    const data = JSON.stringify([...entries, entry], null, 2)
    if (Buffer.byteLength(data) > 1024 ** 2) throw new Error('Index de modèles plein.')
    await fs.mkdir(folder, { recursive: true, mode: 0o700 })
    const tmp = registry + '.' + randomBytes(8).toString('hex')
    try {
      await fs.writeFile(tmp, data, { mode: 0o600, flag: 'wx' })
      await fs.rename(tmp, registry)
    } finally { await fs.unlink(tmp).catch(() => {}) }
  })
  saving = job.catch(() => {})
  return job
}

async function discover() {
  // Isolate independent sources. Keep models found before the deadline, even
  // if another model cache is offline or waiting for the OS to grant access.
  const result = new Map()
  const external=new Set()
  const sources = modelSources(external)
  const pools = sources.map(() => [])
  let finished = false
  const scans = sources.map(async (source,index) => {
    for await (const candidate of source) {
      if (finished) break
      const entry = await inspect(candidate).catch(() => null)
      if (finished) break
      if (entry) pools[index].push(entry)
      if (pools[index].length >= 500) break
    }
  })
  const completed = await boundedProbe(Promise.all(scans).then(()=>true), false, 2200)
  finished = true
  for (const entry of pools.flat()) {
    if (!result.has(entry.canonical)) result.set(entry.canonical, entry)
    if (result.size >= 500) break
  }
  // Two quantizations in different directories can share the same filename.
  const names = new Set()
  for (const model of result.values()) {
    const base = model.name
    let index = 2
    while (names.has(model.name)) model.name = base + ' (' + index++ + ')'
    names.add(model.name)
  }
  return {entries:[...result.values()],partial:!completed,external:[...external].sort()}
}

// An optional directory on an unavailable disk must not block projects or
// the catalogue. Give each independent probe a bounded response time.
export async function boundedProbe(work, fallback, ms=2200) {
  let timer
  const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(fallback),ms)})
  try {return await Promise.race([work,timeout])}
  finally {clearTimeout(timer)}
}
export async function hardware() {
  const cpu = os.cpus()[0]?.model || os.arch()
  videoPromise ??= video(cpu)
  const [gpuInfo, bytes, engine, found] = await Promise.all([
    boundedProbe(videoPromise,{gpu:'',vram:null}),boundedProbe(available(),os.freemem()),
    boundedProbe(detectBackend(),null),discover()])
  const ram = round(os.totalmem() / GiB)
  const free = round(bytes / GiB)
  const backend = current?.backend || engine?.type || null
  const dedicated = backend === 'llama-server' ? (gpuInfo.vram || 0) * 0.85 : 0
  const max = ram - Math.max(2, ram * 0.1) + dedicated
  const models = found.entries.map(({ path, name, size }) => {
    const estimate = round((size / GiB) * 1.25 + 1.5)
    const fit = !ram ? 'unknown' : estimate > max ? 'bad'
      : estimate <= free * 0.8 ? 'good' : 'tight'
    return { path, name, size: round(size / GiB), estimate, fit }
  }).sort((a, b) => a.name.localeCompare(b.name, 'fr'))
  return { cpu, ...gpuInfo, ram, free, server: !!engine, backend, active: current?.ready ? current.name : null, models, partial:found.partial,external:found.external }
}

async function freePort() {
  return new Promise((resolve, reject) => {
    const socket = net.createServer()
    socket.once('error', reject)
    socket.listen(0, '127.0.0.1', () => {
      const { port } = socket.address()
      socket.close(err => err ? reject(err) : resolve(port))
    })
  })
}

function forget(session) {
  if (current !== session) return
  current = undefined
  delete process.env.OSCAR_LLAMAPORT
  delete process.env.OSCAR_LLAMAMODEL
  delete process.env.OSCAR_LLAMATOKEN
}

async function terminate(session) {
  if (!session) return
  forget(session)
  if (session.done) return
  if (session.backend === 'llama-completion') {
    session.stop.abort()
    await session.job?.catch(() => {})
    return
  }
  const child = session.child
  child.kill('SIGTERM')
  await Promise.race([session.closed, sleep(2500, null, { ref: false })])
  if (!session.done) {
    child.kill('SIGKILL')
    await Promise.race([session.closed, sleep(1000, null, { ref: false })])
  }
}

export async function stopModel() {
  loading?.abort(new Error('Chargement du modèle annulé.'))
  await terminate(current)
}

process.once('exit', () => { current?.child?.kill('SIGKILL'); current?.stop?.abort() })

async function ready(port, token, name, signal) {
  const query = async route => {
    const reply = await fetch('http://127.0.0.1:' + port + route, {
      headers: { Authorization: 'Bearer ' + token },
      redirect: 'error', signal: AbortSignal.any([signal, AbortSignal.timeout(1600)])
    })
    if (!reply.ok) {
      await reply.body?.cancel()
      return null
    }
    return reply.json()
  }
  try {
    if ((await query('/health'))?.status !== 'ok') return false
    return (await query('/v1/models'))?.data?.some(m => m.id === name)
  } catch { return false }
}

export async function startModel(file) {
  if (loading) throw new Error('Un modèle est déjà en cours de chargement.')
  if (current?.ready && current.file === file) return
  loading = new AbortController()
  const { signal } = loading
  let session
  try {
    const engine = await detectBackend()
    if (!engine) throw new Error('Installe llama.cpp avec llama-server ou llama-completion.')
    const { executable } = engine
    const model = (await discover()).entries.find(m => m.path === file)
    if (!model) throw new Error('Modèle absent ou invalide. Ajoute d’abord un fichier GGUF complet.')
    signal.throwIfAborted()
    let port
    let standalone = engine.type === 'llama-completion' ? executable : null
    if (!standalone) {
      try { port = await freePort() } catch (e) {
        if (!['EPERM', 'EACCES'].includes(e.code)) throw e
        standalone = await binary('llama-completion')
        if (!standalone) throw new Error('Port local inaccessible. Installe llama-completion pour activer le mode CPU.')
      }
    }
    signal.throwIfAborted()
    await terminate(current)
    signal.throwIfAborted()
    if (standalone) {
      current = { file, name: model.name, canonical: model.canonical, backend: 'llama-completion',
        ready: true, executable: standalone, stop: new AbortController() }
      delete process.env.OSCAR_LLAMAPORT
      delete process.env.OSCAR_LLAMATOKEN
      process.env.OSCAR_LLAMAMODEL = model.name
      return
    }
    const token = randomBytes(32).toString('hex')
    const child = cp.spawn(executable, [
      '--model', model.canonical, '--alias', model.name, '--host', '127.0.0.1', '--port', String(port),
      '--ctx-size', '8192', '--parallel', '1', '--offline', '--no-webui', '--no-slots'
    ], { env: { ...childEnv(), LLAMA_API_KEY: token }, windowsHide: true, stdio: ['ignore', 'ignore', 'pipe'] })
    session = current = { file, child, name: model.name, backend: 'llama-server' }
    let log = ''
    child.stderr.on('data', chunk => { log = (log + chunk).slice(-1800) })
    session.closed = new Promise(resolve => {
      const closed = () => { session.done = true; forget(session); resolve() }
      child.once('error', closed)
      child.once('exit', closed)
    })
    const deadline = Date.now() + 120000
    while (Date.now() < deadline) {
      signal.throwIfAborted()
      if (session.done) {
        const reason = /allocat|out of memory/i.test(log) ? 'Mémoire insuffisante.'
          : /invalid argument|unknown option/i.test(log) ? 'Mets llama.cpp à jour.'
          : 'Vérifie la version de llama.cpp et le format du modèle.'
        throw new Error('llama-server s’est arrêté. ' + reason)
      }
      if (await ready(port, token, model.name, signal)) {
        signal.throwIfAborted()
        if (session.done) continue
        process.env.OSCAR_LLAMAPORT = String(port)
        process.env.OSCAR_LLAMAMODEL = model.name
        process.env.OSCAR_LLAMATOKEN = token
        session.ready = true
        return
      }
      await Promise.race([session.closed, sleep(350, null, { signal })])
    }
    throw new Error('Chargement trop long. Vérifie la mémoire disponible et la version de llama.cpp.')
  } catch (error) {
    await terminate(session)
    if (signal.aborted) throw signal.reason
    throw error
  } finally { loading = undefined }
}

// CPU fallback for machines without a server or with loopback ports disabled.
// Put the prompt in a private temporary file, never on a public command line.
async function oneShot(session, prompt, signal) {
  signal.throwIfAborted()
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'oscar-local-'))
  try {
    const file = path.join(dir, 'input.txt')
    await fs.writeFile(file, prompt, { mode: 0o600, flag: 'wx' })
    const threads = String(Math.min(4, os.availableParallelism()))
    const options = { cwd: dir, windowsHide: true, signal, killSignal: 'SIGKILL',
      env: { ...childEnv(), HOME: dir, TMPDIR: dir, XDG_CACHE_HOME: dir } }
    const job = run(session.executable, [
      '--model', session.canonical, '--single-turn', '--conversation', '--jinja', '--no-escape',
      '--no-display-prompt', '--simple-io', '--no-warmup', '--offline', '--threads', threads,
      '--threads-batch', threads, '--n-gpu-layers', '0', '--device', 'none', '--ctx-size', '8192',
      '--predict', '2048', '--temp', '0.2', '--reasoning', 'off', '--file', file
    ], options)
    job.child.stdin.end()
    const { stdout } = await job
    const text = stdout.replace(/\s*\[end of text\]\s*$/, '').trim()
    if (!text) throw new Error('Réponse vide.')
    return text
  } catch {
    signal.throwIfAborted()
    throw new Error('Échec de llama-completion. Vérifie le fichier GGUF, la version de llama.cpp et la longueur de la demande.')
  } finally { await fs.rm(dir, { recursive: true, force: true, maxRetries: 3 }) }
}

export async function completeLocal({ model, prompt, signal }) {
  const session = current
  if (!session?.ready || session.backend !== 'llama-completion' || session.name !== model) {
    throw new Error('Ce modèle CPU n’est pas actif.')
  }
  if (session.job) throw new Error('Le moteur CPU est déjà occupé.')
  const cancellation = AbortSignal.any([session.stop.signal, AbortSignal.timeout(600000), ...(signal ? [signal] : [])])
  session.job = oneShot(session, prompt, cancellation)
  try { return await session.job } finally { session.job = null }
}
