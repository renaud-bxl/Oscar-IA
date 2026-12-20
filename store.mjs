import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import {createHash, randomUUID} from 'node:crypto'

// Verified from Hugging Face /raw/main/<file> Git LFS pointers.
// Digest pinning is intentional. A changed artifact needs a catalogue update.
const manifest = [
  { id:'qwen3-06', name:'Qwen3 0.6B', usage:'general', params:'0.6B',
    repo:'unsloth/Qwen3-0.6B-GGUF', file:'Qwen3-0.6B-Q4_K_M.gguf',
    bytes:396705472, sha256:'ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a', license:'Apache-2.0' },
  { id:'qwen25-05', name:'Qwen2.5 0.5B Instruct', usage:'general', params:'0.5B',
    repo:'Qwen/Qwen2.5-0.5B-Instruct-GGUF', file:'qwen2.5-0.5b-instruct-q4_k_m.gguf',
    bytes:491400032, sha256:'74a4da8c9fdbcd15bd1f6d01d621410d31c6fc00986f5eb687824e7b93d7a9db', license:'Apache-2.0' },
  { id:'qwen25-coder-15', name:'Qwen2.5 Coder 1.5B Instruct', usage:'code', params:'1.5B',
    repo:'Qwen/Qwen2.5-Coder-1.5B-Instruct-GGUF', file:'qwen2.5-coder-1.5b-instruct-q4_k_m.gguf',
    bytes:1117320768, sha256:'cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046', license:'Apache-2.0' },
  { id:'deepseek-r1-15', name:'DeepSeek R1 Distill Qwen 1.5B', usage:'reasoning', params:'1.5B',
    repo:'unsloth/DeepSeek-R1-Distill-Qwen-1.5B-GGUF', file:'DeepSeek-R1-Distill-Qwen-1.5B-Q4_K_M.gguf',
    bytes:1117321312, sha256:'f3bdf9cf31dee4b57ae4e455a1cb0d01b5c2c1b50d72d3112141c195506c2840', license:'Apache-2.0' },
  { id:'llama32-3', name:'Llama 3.2 3B Instruct', usage:'general', params:'3B',
    repo:'bartowski/Llama-3.2-3B-Instruct-GGUF', file:'Llama-3.2-3B-Instruct-Q4_K_M.gguf',
    bytes:2019377696, sha256:'6c1a2b41161032677be168d354123594c0e6e67d2b9227c84f296ad037c728ff', license:'Llama 3.2 Community License' },
  { id:'qwen3-4', name:'Qwen3 4B', usage:'general', params:'4B',
    repo:'Qwen/Qwen3-4B-GGUF', file:'Qwen3-4B-Q4_K_M.gguf',
    bytes:2497280256, sha256:'7485fe6f11af29433bc51cab58009521f205840f5b4ae3a32fa7f92e8534fdf5', license:'Apache-2.0' },
  { id:'qwen25-coder-7', name:'Qwen2.5 Coder 7B Instruct', usage:'code', params:'7B',
    repo:'Qwen/Qwen2.5-Coder-7B-Instruct-GGUF', file:'qwen2.5-coder-7b-instruct-q4_k_m.gguf',
    bytes:4683073536, sha256:'509287f78cb4d4cf6b3843734733b914b2c158e43e22a7f4bf5e963800894d3c', license:'Apache-2.0' },
  { id:'deepseek-r1-7', name:'DeepSeek R1 Distill Qwen 7B', usage:'reasoning', params:'7B',
    repo:'unsloth/DeepSeek-R1-Distill-Qwen-7B-GGUF', file:'DeepSeek-R1-Distill-Qwen-7B-Q4_K_M.gguf',
    bytes:4683073248, sha256:'78272d8d32084548bd450394a560eb2d70de8232ab96a725769b1f9171235c1c', license:'Apache-2.0' },
  { id:'qwen3-8', name:'Qwen3 8B', usage:'general', params:'8B',
    repo:'Qwen/Qwen3-8B-GGUF', file:'Qwen3-8B-Q4_K_M.gguf',
    bytes:5027783488, sha256:'d98cdcbd03e17ce47681435b5150e34c1417f50b5c0019dd560e4882c5745785', license:'Apache-2.0' },
  { id:'mistral-nemo', name:'Mistral NeMo Instruct 2407', usage:'general', params:'12B',
    repo:'bartowski/Mistral-Nemo-Instruct-2407-GGUF', file:'Mistral-Nemo-Instruct-2407-Q4_K_M.gguf',
    bytes:7477208192, sha256:'7c1a10d202d8788dbe5628dc962254d10654c853cae6aaeca0618f05490d4a46', license:'Apache-2.0' },
  { id:'deepseek-r1-14', name:'DeepSeek R1 Distill Qwen 14B', usage:'reasoning', params:'14B',
    repo:'unsloth/DeepSeek-R1-Distill-Qwen-14B-GGUF', file:'DeepSeek-R1-Distill-Qwen-14B-Q4_K_M.gguf',
    bytes:8988109984, sha256:'67a7933cf2ad596a393c8e13b30bc4da2d50b283e250b78554aed18817eca31c', license:'Apache-2.0' },
  { id:'qwen3-14', name:'Qwen3 14B', usage:'general', params:'14B',
    repo:'Qwen/Qwen3-14B-GGUF', file:'Qwen3-14B-Q4_K_M.gguf',
    bytes:9001752960, sha256:'500a8806e85ee9c83f3ae08420295592451379b4f8cf2d0f41c15dffeb6b81f0', license:'Apache-2.0' },
  { id:'mistral-small-31', name:'Mistral Small 3.1 Instruct 2503', usage:'general', params:'24B',
    repo:'unsloth/Mistral-Small-3.1-24B-Instruct-2503-GGUF', file:'Mistral-Small-3.1-24B-Instruct-2503-Q4_K_M.gguf',
    bytes:14333910592, sha256:'6d670773c3908584349d41a5048d1472226b593c881fd394e8ac196c802e81e2', license:'Apache-2.0' },
  { id:'qwen3-coder-30', name:'Qwen3 Coder 30B A3B Instruct', usage:'code', params:'30B · A3B',
    repo:'unsloth/Qwen3-Coder-30B-A3B-Instruct-GGUF', file:'Qwen3-Coder-30B-A3B-Instruct-Q4_K_M.gguf',
    bytes:18556689568, sha256:'fadc3e5f8d42bf7e894a785b05082e47daee4df26680389817e2093056f088ad', license:'Apache-2.0' },
  { id:'qwen3-32', name:'Qwen3 32B', usage:'reasoning', params:'32B',
    repo:'unsloth/Qwen3-32B-GGUF', file:'Qwen3-32B-Q4_K_M.gguf',
    bytes:19762150048, sha256:'8df67573b2c23484e02ec7af295e39bed7ee774f3771d5fda2978265b59370e7', license:'Apache-2.0' }
]

const GiB = 1024 ** 3
const round = value => Math.round(value * 100) / 100
const directory = path.join(process.env.OSCAR_HOME || path.join(os.homedir(), '.oscar-ia'), 'models')
const hosts = new Set([
  'huggingface.co', 'cdn-lfs.huggingface.co', 'cdn-lfs.hf.co', 'cdn-lfs-us-1.hf.co', 'cdn-lfs-eu-1.hf.co',
  'cas-bridge.xethub.hf.co', 'cas-bridge.xethub-eu.hf.co', 'us.aws.cdn.hf.co', 'us.gcp.cdn.hf.co',
  'cas-server.xethub.hf.co', 'cas-server.xethub-eu.hf.co', 'transfer.xethub.hf.co', 'transfer.xethub-eu.hf.co'
])
class StoreError extends Error {}
function check(ok, message) { if (!ok) throw new StoreError(message) }
function validate(entry) {
  check(/^[A-Za-z0-9][A-Za-z0-9._-]+\/[A-Za-z0-9][A-Za-z0-9._-]+$/.test(entry.repo) &&
    /^[A-Za-z0-9][A-Za-z0-9._-]{0,160}\.gguf$/.test(entry.file) &&
    !entry.file.includes('..') && !/^(?:con|nul|prn|aux|com\d|lpt\d)\./i.test(entry.file) &&
    /^[a-f0-9]{64}$/.test(entry.sha256) && Number.isSafeInteger(entry.bytes) && entry.bytes > 40,
    'Entrée de catalogue incorrecte.')
}

async function request(job, url, offset = 0) {
  for (let hop = 0; hop <= 5; hop++) {
    job.signal.throwIfAborted()
    const target = new URL(url)
    check(target.protocol === 'https:' && !target.port && !target.username && !target.password &&
      hosts.has(target.hostname), 'Destination de téléchargement non autorisée.')
    const headers = {'Accept-Encoding':'identity'}
    if (offset) headers.Range = 'bytes=' + offset + '-'
    const response = await job.fetch(target.href, {
      method:'GET', redirect:'manual', credentials:'omit', referrerPolicy:'no-referrer', headers, signal:job.signal
    })
    if (response.status === 200 || response.status === 206) return response
    await response.body?.cancel()
    if ([301,302,303,307,308].includes(response.status) && response.headers.has('location')) {
      url = new URL(response.headers.get('location'), target).href
      continue
    }
    throw new StoreError('Hugging Face a répondu HTTP ' + response.status + '.')
  }
  throw new StoreError('Trop de redirections.')
}

async function resolve(job, entry) {
  const origin = 'https://huggingface.co/' + entry.repo
  // /raw returns the tiny public pointer for this exact path, never a listing
  // from which the server could choose our filename or a different model.
  const response = await request(job, origin + '/raw/main/' + entry.file)
  check(response.status === 200 && response.body, 'Métadonnées du modèle absentes.')
  let body = ''
  for await (const chunk of response.body) {
    check(body.length + chunk.length <= 2048, 'Métadonnées du modèle incorrectes.')
    body += Buffer.from(chunk).toString('latin1')
  }
  const match = body.match(/^version https:\/\/git-lfs\.github\.com\/spec\/v1\r?\noid sha256:([a-f0-9]{64})\r?\nsize (\d+)\r?\n?$/)
  check(match && match[1] === entry.sha256 && Number(match[2]) === entry.bytes,
    'La taille ou l’empreinte SHA-256 du modèle a changé. Vérifie la fiche du modèle.')
  const sha = response.headers.get('x-repo-commit')
  return origin + '/resolve/' + (/^[a-f0-9]{40}$/.test(sha) ? sha : 'main') + '/' + entry.file
}

async function stat(file) {
  try { return await fs.lstat(file) }
  catch (e) { if (e.code !== 'ENOENT') throw e; return null }
}
async function available(dir) {
  const result = await fs.statfs(dir, {bigint:true})
  return Number(result.bavail * result.bsize)
}
async function prefix(job, file, count, hash) {
  const buf = Buffer.alloc(1024 ** 2)
  let pos = 0
  while (pos < count) {
    job.signal.throwIfAborted()
    const {bytesRead} = await file.read(buf, 0, Math.min(buf.length, count - pos), pos)
    check(bytesRead > 0, 'Fichier partiel illisible.')
    hash.update(buf.subarray(0,bytesRead))
    pos += bytesRead
    job.timer.refresh()
  }
}

async function transfer(job, entry) {
  const {dir, signal, state} = job
  const destination = path.join(dir, entry.file)
  const partial = path.join(dir, '.oscar-' + entry.sha256 + '.part')
  const temp = path.join(dir, '.oscar-' + randomUUID() + '.tmp')
  const exists = 'Un fichier de ce nom existe déjà. Aucun remplacement effectué.'
  signal.throwIfAborted()
  await fs.mkdir(dir, {recursive:true, mode:0o700})
  check((await fs.lstat(dir)).isDirectory(), 'Le dossier des modèles est un lien ou un fichier.')
  check(!await stat(destination), exists)
  const old = await stat(partial)
  if (old) check(old.isFile() && old.nlink === 1 && old.size < entry.bytes,
    'Fichier de reprise invalide. Vérifie le dossier des modèles.')
  const offset = old?.size || 0
  const reserve = 256 * 1024 ** 2
  check(await job.diskFree(dir) >= entry.bytes - offset + reserve,
    'Espace disque insuffisant. Prévois aussi 256 Mio de marge.')
  const url = await resolve(job, entry)
  let handle, owned = false, retain = true
  try {
    signal.throwIfAborted()
    if (old) {
      // Move the previous partial out of reach of other simultaneous attempts.
      await fs.rename(partial, temp)
      owned = true
      const info = await fs.lstat(temp)
      check(info.isFile() && info.nlink === 1 && info.ino === old.ino && info.dev === old.dev && info.size === offset,
        'Fichier partiel modifié.')
      handle = await fs.open(temp, fs.constants.O_RDWR | (fs.constants.O_NOFOLLOW || 0))
    } else {
      handle = await fs.open(temp, 'wx+', 0o600)
      owned = true
    }
    state.received = offset
    let hash = createHash('sha256')
    if (offset) await prefix(job, handle, offset, hash)
    const response = await request(job, url, offset)
    check(response.body, 'Réponse de téléchargement vide.')
    if (response.status === 206) {
      check(response.headers.get('content-range') === 'bytes ' + offset + '-' + (entry.bytes-1) + '/' + entry.bytes,
        'La plage de reprise du serveur est incorrecte.')
    } else if (offset) {
      // Range was ignored. This is a new complete response, not an append.
      await handle.truncate(0)
      state.received = 0
      hash = createHash('sha256')
    }
    const length = response.headers.get('content-length')
    check(length === null || Number(length) === entry.bytes - state.received, 'Taille annoncée incorrecte.')
    for await (const chunk of response.body) {
      signal.throwIfAborted()
      check(chunk.length <= entry.bytes - state.received, 'Le téléchargement dépasse la taille prévue.')
      let pos = 0
      while (pos < chunk.length) {
        const {bytesWritten} = await handle.write(chunk, pos, chunk.length-pos, state.received)
        check(bytesWritten > 0, 'Écriture du modèle impossible.')
        pos += bytesWritten
        state.received += bytesWritten
      }
      hash.update(chunk)
      job.timer.refresh()
    }
    check(state.received === entry.bytes, 'Téléchargement interrompu. Relance-le pour le reprendre.')
    retain = false
    check(hash.digest('hex') === entry.sha256, 'L’empreinte SHA-256 du fichier ne correspond pas au catalogue.')
    const header = Buffer.alloc(8)
    await handle.read(header, 0, header.length, 0)
    check(header.toString('latin1',0,4) === 'GGUF' && [2,3].includes(header.readUInt32LE(4)), 'Format GGUF invalide.')
    await handle.sync()
    await handle.close()
    handle = null
    signal.throwIfAborted()
    job.committing = true
    // link creates an atomic final name and, unlike rename, cannot overwrite an existing file.
    await fs.link(temp, destination)
  } finally {
    await handle?.close().catch(() => {})
    if (owned) {
      if (retain && !job.cancelled && state.received > 0 && state.received < entry.bytes) {
        await fs.link(temp, partial).catch(() => {})
      }
      await fs.unlink(temp).catch(() => {})
    }
  }
}

function describe(error) {
  if (error instanceof StoreError) return error.message
  if (error.code === 'EEXIST') return 'Un fichier de ce nom existe déjà. Aucun remplacement effectué.'
  if (error.code === 'ENOSPC' || error.code === 'EDQUOT') return 'Espace disque insuffisant.'
  if (['EACCES','EPERM','EROFS','ENOTSUP'].includes(error.code)) return 'Dossier des modèles inaccessible ou incompatible avec les liens physiques.'
  return 'Transfert impossible. Vérifie le réseau et le dossier des modèles, puis réessaie.'
}

// Dependency injection for offline tests. Only the default functions below are bound to IPC.
export function createStore({entries=manifest, dir=directory, fetcher=(...args)=>fetch(...args), diskFree=available} = {}) {
  const records = new Map(entries.map(entry => {
    validate(entry)
    return [entry.id, Object.freeze({...entry})]
  }))
  const get = id => {
    check(records.has(id), 'Modèle inconnu.')
    return records.get(id)
  }
  const source = id => 'https://huggingface.co/' + get(id).repo
  function catalog(hw = {}) {
    const ram = hw.ram || 0
    const usable = ram - Math.max(2, ram*0.1) + (hw.backend === 'llama-server' ? (hw.vram || 0)*0.85 : 0)
    return [...records.values()].map(({sha256,bytes,...entry}) => {
      const size = round(bytes / GiB)
      const estimate = round(bytes / GiB * 1.25 + 1.5)
      const fit = estimate > usable ? 'bad' : estimate <= (hw.free || 0)*0.8 ? 'good' : 'tight'
      const installed = !!hw.models?.some(m => typeof m.path === 'string' &&
        path.basename(m.path).toLowerCase() === entry.file.toLowerCase() && (m.size == null || m.size === size))
      return {...entry, size, estimate, fit, installed}
    })
  }
  let state = {id:'', status:'idle', received:0, total:0, error:''}
  let active
  const progress = () => ({...state})
  function download(id) {
    const entry = get(id)
    check(!active, 'Un téléchargement est déjà en cours.')
    state = {id,status:'downloading',received:0,total:entry.bytes,error:''}
    const controller = new AbortController()
    const job = active = {controller, signal:controller.signal, state, dir, fetch:fetcher, diskFree}
    job.timer = setTimeout(() => controller.abort(new StoreError('Transfert trop lent. Relance le téléchargement.')), 60000)
    job.timer.unref()
    job.done = transfer(job, entry).then(() => { state.status = 'done' }, error => {
      if (job.cancelled) state.status = 'cancelled'
      else {
        state.status = 'error'
        state.error = describe(job.signal.aborted ? job.signal.reason : error)
      }
    }).finally(() => {
      clearTimeout(job.timer)
      controller.abort()
      active = null
    })
    return progress()
  }
  function cancelDownload() {
    if (active && !active.committing && state.status === 'downloading') {
      active.cancelled = true
      active.controller.abort()
      state.status = 'cancelled'
    }
    return progress()
  }
  const settled = async () => { await active?.done; return progress() }
  return {catalog,source,progress,download,cancelDownload,settled}
}
export const {catalog,source,progress,download,cancelDownload,settled} = createStore()
