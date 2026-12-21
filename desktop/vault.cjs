'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')
const {randomUUID} = require('node:crypto')

const providers = new Set(['openai','claude','gemini','mistral','deepseek','lmstudio'])
// Older versions may have stored Muse in the same encrypted record. Retain
// the entry when re-sealing other changes, without exposing or restoring it.
const storedProviders = new Set([...providers,'muse'])
const activeIds = entries => [...entries.keys()].filter(id => providers.has(id))
const linuxBackends = new Set(['gnome_libsecret','kwallet','kwallet5','kwallet6'])
const unavailable = 'Le stockage sécurisé de ce système est indisponible. Utilise une clé de session.'
const failed = 'Mise à jour de la clé impossible. Vérifie le stockage et réessaie en dehors d’une mission.'

function supported(storage, platform) {
  try {
    if (!storage?.isEncryptionAvailable() || typeof storage.encryptString !== 'function' ||
        typeof storage.decryptString !== 'function') return false
    if (platform === 'linux') return linuxBackends.has(storage.getSelectedStorageBackend())
    // DPAPI and Keychain are the only native backends on these platforms.
    return platform === 'win32' || platform === 'darwin'
  } catch { return false }
}

function validKey(key) {
  return typeof key === 'string' && key.length <= 8192 && key.trim().length > 0 && !/[\x00-\x1f\x7f]/.test(key)
}

// Provider IDs are inside the encrypted record as well as the credentials.
// No raw data from safeStorage, the filesystem or the bridge is returned to the UI.
function openRecord(storage, data) {
  if (data === null) return new Map()
  const record = JSON.parse(storage.decryptString(data))
  if (record?.version !== 1 || !Array.isArray(record.entries) || record.entries.length > storedProviders.size) throw Error()
  const values = new Map()
  for (const pair of record.entries) {
    if (!Array.isArray(pair) || pair.length !== 2 || !storedProviders.has(pair[0]) ||
        values.has(pair[0]) || !validKey(pair[1])) throw Error()
    values.set(pair[0],pair[1])
  }
  return values
}

async function readFile(file) {
  let info
  try { info = await fs.lstat(file) } catch (e) {
    if (e.code === 'ENOENT') return null
    throw e
  }
  if (!info.isFile() || info.nlink !== 1 || info.size === 0 || info.size > 1024 * 1024) throw Error()
  const handle = await fs.open(file, fs.constants.O_RDONLY | (fs.constants.O_NOFOLLOW || 0))
  try {
    const current = await handle.stat()
    if (current.ino !== info.ino || current.dev !== info.dev || current.size !== info.size) throw Error()
    return await handle.readFile()
  } finally { await handle.close() }
}

function createVault({directory, storage, bridge, platform = process.platform}) {
  const file = path.join(directory, 'oscar-provider-keys.bin')
  let ciphertext = null, ids = [], usable = false, queue = Promise.resolve()
  const enabled = () => usable && supported(storage,platform)
  function serial(fn) {
    const result = queue.then(fn)
    queue = result.then(() => {}, () => {})
    return result
  }

  function restore() {
    return serial(async () => {
      usable = false
      ids = []
      if (!supported(storage,platform)) return false
      try {
        ciphertext = await readFile(file)
        const record = openRecord(storage,ciphertext)
        ids = activeIds(record)
        usable = true
        const results = await Promise.allSettled(ids.map(id => bridge.call('key',{id,key:record.get(id)})))
        return results.every(r => r.status === 'fulfilled')
      } catch {
        // A locked keyring or a damaged file must never trigger plaintext storage
        // or an automatic replacement of existing credentials.
        usable = false
        return false
      }
    })
  }

  async function unchanged() {
    const disk = await readFile(file)
    if (ciphertext === null ? disk !== null : !disk || !disk.equals(ciphertext)) {
      usable = false
      throw Error()
    }
  }

  async function change(id, key) {
    const entries = openRecord(storage,ciphertext)
    const previous = entries.get(id) || ''
    if (key) entries.set(id,key)
    else entries.delete(id)
    const sealed = storage.encryptString(JSON.stringify({version:1, entries:[...entries]}))
    if (!Buffer.isBuffer(sealed) || !sealed.length || sealed.length > 1024*1024 || !enabled()) throw Error()
    await fs.mkdir(directory,{recursive:true,mode:0o700})
    await unchanged()
    const tmp = file + '.' + randomUUID() + '.tmp'
    const handle = await fs.open(tmp,'wx',0o600)
    let applied = false
    try {
      try { await handle.writeFile(sealed); await handle.sync() } finally { await handle.close() }
      // A busy bridge may reject the update. Commit only after its acknowledgement.
      await bridge.call('key',{id,key})
      applied = true
      await unchanged()
      if (!enabled()) throw Error()
      await fs.rename(tmp,file)
      ciphertext = sealed
      ids = activeIds(entries)
    } catch (error) {
      if (applied) {
        try { await bridge.call('key',{id,key:previous}) } catch { usable = false }
      }
      throw error
    } finally { await fs.unlink(tmp).catch(() => {}) }
  }

  function request(action, payload = {}) {
    return serial(async () => {
      if (action === 'keyStatus') {
        return enabled() ? {enabled:true,ids:[...ids]} : {enabled:false,ids:[]}
      }
      const id = payload.id
      if (!providers.has(id) && !(action === 'key' && ['muse','genspark'].includes(id))) throw Error('Fournisseur de clé inconnu.')
      if (!['key','keyStore','keyForget'].includes(action)) throw Error('Commande inconnue.')
      const raw = action === 'keyForget' ? '' : payload.key
      if (!(action !== 'keyStore' && raw === '') && !validKey(raw)) throw Error('Clé invalide.')
      if (action !== 'key' && !enabled()) throw Error(unavailable)
      try {
        if (action === 'key') await bridge.call('key',{id,key:raw.trim()})
        else await change(id,raw.trim())
        return true
      } catch { throw Error(failed) }
    })
  }
  return {request, restore, settled:() => queue}
}

module.exports = {createVault}
