'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')

const scheme = 'oscar-ui'
const origin = scheme + '://app/'
const entry = origin + 'index.html'
const assets = new Map([
  ['cli.js','text/javascript; charset=utf-8'],['brain-oauth.js','text/javascript; charset=utf-8'],
  ['manus.js','text/javascript; charset=utf-8'],
  ['genspark.js', 'text/javascript; charset=utf-8'],
  ['muse.js', 'text/javascript; charset=utf-8'],
  ['muse.css', 'text/css; charset=utf-8'],
  ['second-brain.js', 'text/javascript; charset=utf-8'],
  ['second-brain.css', 'text/css; charset=utf-8'],
  ['brands.js', 'text/javascript; charset=utf-8'],
  ['store.js', 'text/javascript; charset=utf-8'],['store.css', 'text/css; charset=utf-8'],
  ['index.html', 'text/html; charset=utf-8'],
  ['i18n.js', 'text/javascript; charset=utf-8'],
  ['i18n-ui.js', 'text/javascript; charset=utf-8'],
  ['i18n-extra.js', 'text/javascript; charset=utf-8'],
  ['i18n-logs.js', 'text/javascript; charset=utf-8'],
  ['setup.js', 'text/javascript; charset=utf-8'],
  ['setup.css', 'text/css; charset=utf-8'],
  ['app.js', 'text/javascript; charset=utf-8'],
  ['art.js', 'text/javascript; charset=utf-8'],
  ['graph.js', 'text/javascript; charset=utf-8'],
  ['pilot.js', 'text/javascript; charset=utf-8'],
  ['pilot.css', 'text/css; charset=utf-8'],
  ['style.css', 'text/css; charset=utf-8'],
  ['graph.css', 'text/css; charset=utf-8'],
  ['logo.svg', 'image/svg+xml']
])
const urls = new Map([...assets.keys()].map(name => [origin + name, name]))
const actions = new Set([
  'cliInspect','cliCheck','cliLogin','manusApi','cliPrepare','cliSimulate','cliDiscard',
  'oauthStatus','oauthDiscover','oauthAuthorize','oauthCancel','oauthDisconnect',
  'sbExample','sbPrepareBatch','sbCommitBatch',
  'gsInspect','gsPreview','gsDiscard','gsCommit',
  'museOpen','museClose','musePreview','museDiscard','museCommit','musePoll','museDownload',
  'sbStatus','sbConnect','sbCheckReadOnly','sbDiagnose','sbDisconnect','sbDiscard','sbPrepareSearch','sbSearch','sbPrepareLookup','sbPrepareRead',
  'sbPrepareWrite','sbCommitWrite','sbSimulate',
  'installVibe','authorizeAgent',
  'init','planReply','vault','keyStatus','keyForget','keyStore','helpLink','settings','catalog','progress','download','cancelDownload','modelLink','advice','pilotPlan','reply','providers','hardware','folder','gguf','probe','key','register','start','stop',
  'create','get','cancel','configure','run','note','removeNote','export','modelFolder'
])
const csp = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; form-action 'none'; base-uri 'none'; frame-ancestors 'none'"

async function serve(root, request) {
  // Resolve only exact, pre-declared asset names. URLs never become filesystem paths.
  const name = urls.get(request.url)
  if (request.method !== 'GET' || !name) return new Response(null, {status:403})
  try {
    const file = path.join(root, 'public', name)
    if (!(await fs.lstat(file)).isFile()) throw Error()
    return new Response(await fs.readFile(file), {headers:{
      'Content-Type':assets.get(name), 'X-Content-Type-Options':'nosniff',
      'Content-Security-Policy':csp, 'Cache-Control':'no-store', 'Referrer-Policy':'no-referrer'
    }})
  } catch { return new Response(null, {status:404}) }
}

function trusted(event, window) {
  if (!window || window.isDestroyed() || event.sender !== window.webContents) return false
  const frame = event.senderFrame
  return !!frame && frame === window.webContents.mainFrame && frame.url === entry
}

function validate(action, payload) {
  if (!actions.has(action)) throw Error('Commande inconnue.')
  if (!payload || Object.getPrototypeOf(payload) !== Object.prototype ||
      Buffer.byteLength(JSON.stringify(payload)) > 1_000_000) {
    throw Error('Demande invalide ou trop volumineuse.')
  }
}

function secureSession(ses, root) {
  ses.protocol.handle(scheme, req => serve(root, req))
  ses.webRequest.onBeforeRequest((req, respond) => respond({cancel:!urls.has(req.url)}))
  ses.setPermissionRequestHandler((_contents, _permission, respond) => respond(false))
  ses.setPermissionCheckHandler(() => false)
  ses.setDevicePermissionHandler(() => false)
  ses.on('will-download', event => event.preventDefault())
}

function secureContents(contents) {
  contents.setWindowOpenHandler(() => ({action:'deny'}))
  for (const name of ['will-navigate','will-frame-navigate','will-redirect','will-attach-webview']) {
    contents.on(name, event => event.preventDefault())
  }
}

module.exports = {scheme, entry, assets, trusted, validate, serve, secureSession, secureContents}
