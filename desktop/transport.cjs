'use strict'
const {spawn} = require('node:child_process')
const path = require('node:path')
const {createInterface} = require('node:readline')

function launch(root, executable = process.execPath) {
  // Electron's own Node runtime reads a normal, unpacked bridge.mjs.
  const env = {...process.env, ELECTRON_RUN_AS_NODE:'1'}
  // On Windows, environment names are case-insensitive.
  for (const key of Object.keys(env)) if (key.toUpperCase() === 'MODEL_API_KEY') delete env[key]
  for (const key of ['NODE_OPTIONS','NODE_PATH','OSCAR_LLAMAPORT','OSCAR_LLAMATOKEN','OSCAR_LLAMAMODEL']) delete env[key]
  const child = spawn(executable, [path.join(root, 'bridge.mjs')], {
    cwd:root, env, windowsHide:true, shell:false, stdio:['pipe','pipe','ignore']
  })
  const pending = new Map()
  let serial = 0, closed = false, stopping = false
  const finished = new Promise(resolve => child.once('close', resolve))
  function disconnected() {
    closed = true
    for (const item of pending.values()) {
      clearTimeout(item.timer)
      item.reject(Error('Le moteur local s’est arrêté. Relance Oscar IA.'))
    }
    pending.clear()
  }
  child.once('error', disconnected)
  child.once('close', disconnected)
  child.stdin.on('error', disconnected)
  child.stdout.on('error', disconnected)
  const lines = createInterface({input:child.stdout, crlfDelay:Infinity})
  lines.on('line', line => {
    let reply
    try { reply = JSON.parse(line) } catch { return }
    const item = pending.get(reply?.id)
    if (!item) return
    pending.delete(reply.id)
    clearTimeout(item.timer)
    if (reply.error != null) item.reject(Error(String(reply.error)))
    else item.resolve(reply.value)
  })
  function call(action, payload = {}) {
    if (closed || stopping) return Promise.reject(Error('Le moteur local est arrêté.'))
    if (pending.size >= 64) return Promise.reject(Error('Trop de demandes simultanées.'))
    const id = ++serial
    return new Promise((resolve, reject) => {
      const line = JSON.stringify({id, action, payload}) + '\n'
      const timer = setTimeout(() => {
        pending.delete(id)
        reject(Error('Le moteur local ne répond pas.'))
      }, 300_000)
      pending.set(id, {resolve, reject, timer})
      child.stdin.write(line, 'utf8', err => { if (err) disconnected() })
    })
  }
  async function close() {
    if (stopping) return finished
    stopping = true
    // EOF gives bridge.mjs enough time to stop any running local model.
    child.stdin.end()
    const timer = setTimeout(() => child.kill('SIGKILL'), 6000)
    try { await finished } finally { clearTimeout(timer) }
  }
  return {call, close}
}

module.exports = {launch}
