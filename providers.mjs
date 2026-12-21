// OSCAR IA · adaptateurs de texte. Seul le serveur importe ce module.
import { accessSync, constants, lstatSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir, homedir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { execFile, execFileSync } from 'node:child_process'
import { promisify } from 'node:util'

const runFile = promisify(execFile)
const activeProcesses = new Set()
process.once('exit', () => {
  for (const child of activeProcesses) child.kill('SIGKILL')
})
const providersById = {
  openai: { name: 'OpenAI', keyEnv: 'OPENAI_API_KEY', models: ['gpt-5.4-mini', 'gpt-5.4'],
    apps: ['ChatGPT'], cli: 'codex', cliName: 'Codex', cliModels: ['default', 'gpt-5.4-mini', 'gpt-5.4'] },
  claude: { name: 'Claude', keyEnv: 'ANTHROPIC_API_KEY', models: ['claude-sonnet-4-6', 'claude-haiku-4-5'],
    apps: ['Claude'], cli: 'claude', cliName: 'Claude Code', cliModels: ['sonnet', 'opus', 'haiku', 'fable'] },
  gemini: { name: 'Gemini', keyEnv: 'GEMINI_API_KEY', models: ['gemini-helium', 'gemini-3.8-flash'],
    apps: ['Gemini', 'Google Gemini'], cli: 'gemini-api', cliName: 'Gemini API CLI' },
  muse: { name: 'Muse', keyEnv: 'MODEL_API_KEY', models: ['muse-spark-1.3', 'muse-spark-1.1'],
    apps: ['Muse'] },
  // Model IDs and availability depend on the Genspark Router account.
  genspark: { name: 'Genspark Router', keyEnv: 'GENSPARK_ROUTER_KEY', models: [], apps: [] },
  mistral: { name: 'Mistral', keyEnv: 'MISTRAL_API_KEY', models: ['mistral-small-latest', 'mistral-medium-latest', 'mistral-large-latest'],
    apps: ['Vibe', 'Le Chat', 'Mistral', 'Mistral Le Chat', 'Le Chat - Mistral AI', 'Le Chat – Mistral AI', 'Mistral Vibe'], cli: 'vibe', cliName: 'Vibe Code', cliModels: ['mistral-large-4-0', 'mistral-medium-latest'] },
  deepseek: { name: 'DeepSeek', keyEnv: 'DEEPSEEK_API_KEY', models: ['deepseek-flash', 'deepseek-v4-pro'],
    apps: ['DeepSeek', 'DeepSeek Harness'] },
  ollama: { name: 'Ollama', apps: ['Ollama'] },
  lmstudio: { name: 'LM Studio', apps: ['LM Studio'], keyEnv: 'LM_API_TOKEN' },
  oscar: { name: 'OSCAR Local', apps: [] }
}

// These Model API and Router sessions are independent of Muse Code and
// GenCode sign-ins. Neither session key is inherited or exported to children.
let museSessionKey = '', routerSessionKey = ''
function sessionValue(name, value) {
  if (typeof value !== 'string' || value.length > 8192 || (value && !/^[\x21-\x7e]+$/.test(value))) {
    throw new Error(name + ' · clé de session invalide.')
  }
  return value
}
export function setMuseSessionKey(value) { museSessionKey = sessionValue('Muse', value) }
export function setRouterSessionKey(value) { routerSessionKey = sessionValue('Genspark Router', value) }

function keyOf(cfg) {
  if (cfg === providersById.muse) return museSessionKey
  if (cfg === providersById.genspark) return routerSessionKey
  return cfg.keyEnv ? process.env[cfg.keyEnv]?.trim() : undefined
}

// Le nom d'une app de chat ne se déduit jamais de la présence du client CLI.
function regular(path, maxSize = Infinity) {
  try {
    const stat = lstatSync(path)
    return stat.isFile() && stat.size <= maxSize
  } catch { return false }
}

function macApp(name, dir) {
  const bundle = join(dir, name + '.app')
  const plist = join(bundle, 'Contents', 'Info.plist')
  if (!regular(plist, 512 * 1024)) return
  try {
    if (realpathSync(plist) !== plist) return
    // « Vibe » est également le nom d'autres logiciels sans rapport avec Mistral.
    if (name === 'Vibe') {
      const data = readFileSync(plist, 'utf8')
      const identifier = data.startsWith('bplist') && process.platform === 'darwin'
        ? execFileSync('/usr/bin/plutil', ['-extract','CFBundleIdentifier','raw','-o','-',plist],
            { encoding:'utf8', env:{PATH:'/usr/bin:/bin'}, timeout:800, stdio:['ignore','pipe','ignore'] }).trim()
        : data.match(/<key>CFBundleIdentifier<\/key>\s*<string>([^<]+)<\/string>/)?.[1]
      if (identifier !== 'ai.mistral.lechat.desktop') return
    }
    return name
  } catch { return }
}

// Lire uniquement les lanceurs des applications installées, jamais les profils des navigateurs.
function linuxLaunchers(dirs) {
  const names = new Set()
  for (const dir of dirs) {
    let entries
    try { entries = readdirSync(dir) } catch { continue }
    for (const entry of entries) {
      if (!entry.endsWith('.desktop')) continue
      const path = join(dir, entry)
      if (!regular(path, 64 * 1024)) continue
      if (/^(chrome|msedge|brave|chromium)-[a-p]{32}-/.test(entry)) {
        try {
          const content = readFileSync(path, 'utf8')
          if (!/^Hidden=true\s*$/m.test(content)) names.add(content.match(/^Name=([^\r\n]+)$/m)?.[1])
        } catch { /* Lanceur inaccessible. */ }
      } else names.add(entry.slice(0, -8).toLowerCase())
    }
  }
  return names
}

export function desktopInventory({platform = process.platform, home = homedir(), env = process.env,
  macRoot = '/Applications', linuxDirs} = {}) {
  const result = {}
  const userApps = join(home, 'Applications')
  const macDirs = [macRoot, userApps, ...['Chrome Apps.localized','Edge Apps.localized','Brave Apps.localized',
    'Chromium Apps.localized','Chrome Apps','Edge Apps'].map(folder => join(userApps, folder))]
  const winLocal = env.LOCALAPPDATA || join(home,'AppData','Local')
  const winDirs = [env.ProgramFiles, env['ProgramFiles(x86)'], winLocal, join(winLocal,'Programs')].filter(Boolean)
  const winMenu = join(env.APPDATA || join(home,'AppData','Roaming'),'Microsoft','Windows','Start Menu','Programs')
  const launchers = platform === 'linux' && linuxLaunchers(linuxDirs || [
    '/usr/share/applications', '/usr/local/share/applications', '/var/lib/flatpak/exports/share/applications',
    join(home,'.local','share','flatpak','exports','share','applications'),
    join(env.XDG_DATA_HOME || join(home,'.local','share'),'applications')
  ])
  for (const [id, cfg] of Object.entries(providersById)) {
    let found
    for (const name of cfg.apps) {
      if (platform === 'darwin') {
        for (const dir of macDirs) {
          found = macApp(name, dir)
          if (found) break
        }
      } else if (platform === 'win32') {
        const exe = name + '.exe'
        const installed = name === 'Vibe'
          ? winDirs.some(dir => regular(join(dir,'Mistral','Vibe',exe)))
          : winDirs.some(dir => regular(join(dir,name,exe))) ||
            regular(join(winLocal,'Microsoft','WindowsApps',exe)) ||
            (id === 'claude' && regular(join(winLocal,'AnthropicClaude',exe))) ||
            ['', 'Chrome Apps', 'Edge Apps', 'Brave Apps'].some(folder => regular(join(winMenu,folder,name + '.lnk')))
        if (installed) found = name
      } else if (platform === 'linux') {
        const slug = name.toLowerCase().replaceAll(' ', '-')
        if (name === 'Vibe' ? launchers.has('ai.mistral.lechat') :
            launchers.has(name) || launchers.has(slug) || launchers.has(slug.replaceAll('-','')))
          found = name
      }
      if (found) break
    }
    result[id] = {desktop:Boolean(found), desktopName:found || ''}
  }
  return result
}

// The native chat app, a supported client, and a working account are three
// different facts. Discovery never runs an agent or tries an inference.
const clients = {
  openai: {command:'codex',name:'Codex',models:['default','gpt-5.4-mini','gpt-5.4']},
  claude: {command:'claude',name:'Claude Code',models:['default','sonnet','opus','haiku']},
  gemini: {command:'agy',name:'Antigravity',models:['default']},
  deepseek: {command:'dsh',name:'DeepSeek Harness',models:['default']},
  mistral: {command:'vibe-acp',name:'Vibe ACP',models:['default']}
}
const vibeRoot = () => join(homedir(),'.oscar-ia','connectors','vibe')

// Only known executable names. No shell, .cmd or .bat files.
function executable(command) {
  const home = homedir()
  const mac = process.platform === 'darwin'
  const candidates = [
    ...(process.env.PATH || '').split(delimiter).filter(d => d && isAbsolute(d)),
    ...(mac ? ['/opt/homebrew/bin', '/usr/local/bin'] : []),
    join(home, '.local', 'bin')
  ].map(d => join(d, command + (process.platform === 'win32' ? '.exe' : '')))
  if (command === 'vibe-acp') candidates.push(join(vibeRoot(),'bin','vibe-acp'))
  if (mac) {
    for (const root of ['/Applications', join(home, 'Applications')]) {
      if (command === 'codex') candidates.push(
        join(root,'ChatGPT.app','Contents','Resources','codex-cli','bin','codex'),
        join(root,'Codex.app','Contents','Resources','codex'))
      if (command === 'agy') candidates.push(join(root,'Gemini.app','Contents','Helpers','agy'))
      if (command === 'dsh') candidates.push(join(root,'DeepSeek Harness.app','Contents','Resources','runtime','cli','bin','dsh'))
    }
  }
  if (process.platform === 'win32') {
    for (const root of [process.env.ProgramFiles, process.env.LOCALAPPDATA && join(process.env.LOCALAPPDATA,'Programs')].filter(Boolean)) {
      if (command === 'dsh') candidates.push(join(root,'DeepSeek Harness','resources','runtime','cli','bin','dsh.exe'))
      if (command === 'codex') candidates.push(join(root,'ChatGPT','resources','codex-cli','bin','codex.exe'))
    }
  }
  return candidates.find(path => {
    try {
      accessSync(path, constants.X_OK)
      return statSync(path).isFile()
    } catch { return false }
  })
}

function mode(id, name, ready, detail, models) {
  return { id, name, ready, detail, models: [...models], defaultModel: models[0] || '' }
}

function accountMode(id) {
  const client = clients[id]
  const installed = Boolean(executable(client.command)) && !(id === 'mistral' && process.platform === 'win32')
  const detail = installed ? client.name + ' détecté. Teste le compte dans Oscar.'
    : client.name + ' requis pour travailler dans Oscar sans saisir de clé.'
  // Keep the existing Codex identifier for previously saved teams.
  return {...mode(id === 'openai' ? 'cli' : 'account', client.name, installed, detail, client.models),
    account:true, installed, canInstall:id==='mistral'&&!installed&&process.platform!=='win32'&&!!executable('uv')}
}

// Only after a separate installation confirmation. Neither command arguments
// nor install destinations can be supplied by a project, the renderer or an AI.
let installingVibe = false
export async function installVibe() {
  const uv = executable('uv')
  if (!uv || installingVibe || !accountMode('mistral').canInstall) throw Error('Installation indisponible.')
  installingVibe = true
  const root = vibeRoot()
  const env = {...cliEnvironment(), UV_TOOL_DIR:join(root,'tools'), UV_TOOL_BIN_DIR:join(root,'bin'),
    UV_CACHE_DIR:join(root,'cache'), UV_PYTHON_INSTALL_DIR:join(root,'python'), UV_HTTP_RETRIES:'1'}
  let running
  try {
    const execution = runFile(uv,['tool','install','--no-config','--default-index','https://pypi.org/simple',
      '--no-build','mistral-vibe'],{env,cwd:tmpdir(),timeout:180000,killSignal:'SIGKILL',maxBuffer:byteLimit})
    running = execution.child
    activeProcesses.add(running)
    running.stdin?.end()
    await execution
    if (!accountMode('mistral').installed) throw Error()
    return true
  } catch {
    throw Error('Installation de Vibe ACP impossible. Vérifie le réseau et le guide de connexion.')
  } finally { activeProcesses.delete(running); installingVibe = false }
}

function cliMode(id, cfg, binary) {
  const needsKey = id === 'claude' || id === 'mistral'
  const ready = Boolean(binary && (!needsKey || keyOf(cfg)))
  let detail = ({
    openai: 'Connexion Codex requise. Lecture seule, commandes désactivées. « default » suit le modèle de Codex.',
    claude: 'Claude Code en mode texte sans outils, avec ta clé API Anthropic.',
    gemini: 'Client Google sans outils. Configure gemini-api ou indique une clé Gemini.',
    mistral: 'Vibe Code avec ta clé API Mistral, outils désactivés.'
  })[id]
  if (!binary) detail = 'Exécutable « ' + cfg.cli + ' » introuvable. ' + detail
  else if (!ready) detail = 'Ajoute ' + cfg.keyEnv + '. ' + detail
  return { ...mode('cli', cfg.cliName, ready, detail, cfg.cliModels || cfg.models), installed:Boolean(binary) }
}

const localHosts = { ollama: 'http://127.0.0.1:11434', lmstudio: 'http://127.0.0.1:1234' }
const bearer = key => key ? { Authorization: 'Bearer ' + key } : {}
const byteLimit = 3 * 1024 * 1024

function statusError(name, status) {
  const help = ({
    400: 'Vérifie le modèle, le format et la taille de la demande.',
    401: 'Authentification refusée. Vérifie ta clé.',
    402: 'Vérifie les crédits disponibles pour cette API.',
    403: 'Accès refusé pour ce compte.',
    404: 'Modèle ou service introuvable.',
    413: 'Le contexte transmis est trop volumineux.',
    422: 'Le modèle refuse les paramètres.',
    429: 'Quota épuisé ou limite de débit atteinte.',
    503: 'Service indisponible ou modèle en cours de chargement.'
  })[status] || 'La demande a échoué.'
  return new Error(name + ' · HTTP ' + status + '. ' + help)
}

async function request(name, url, headers, body, signal) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET', signal, redirect: 'error',
    headers: body ? { 'Content-Type': 'application/json', ...headers } : headers,
    body: body && JSON.stringify(body)
  }).catch(() => {
    signal.throwIfAborted()
    throw new Error(name + ' · connexion impossible. Vérifie le réseau ou le serveur local.')
  })
  // Ne jamais remonter une réponse d'erreur brute ou les en-têtes au client.
  if (!response.ok) {
    await response.body?.cancel().catch(() => {})
    throw statusError(name, response.status)
  }
  const bytes = []
  let length = 0
  try {
    for await (const chunk of response.body || []) {
      length += chunk.byteLength
      if (length > byteLimit) break
      bytes.push(chunk)
    }
  } catch {
    // The response can fail after HTTP 200. Do not expose transport diagnostics.
    signal.throwIfAborted()
    throw new Error(name + ' · réponse du service invalide.')
  }
  if (length > byteLimit) throw new Error(name + ' · réponse trop volumineuse.')
  try {
    const json = JSON.parse(Buffer.concat(bytes).toString('utf8'))
    if (json && !json.error && !['failed','cancelled','canceled'].includes(json.status)) return json
  } catch { /* Réponse non JSON */ }
  throw new Error(name + ' · réponse du service invalide.')
}

function isLocalTag(tag) {
  const id = tag?.name || tag?.model
  return typeof id === 'string' && !tag.remote_host && !tag.remote_model &&
    !/(?:^|[-:/])cloud(?:[-:/]|$)|ollama\.com/i.test(id)
}

function validModelName(name) {
  return typeof name === 'string' && name.trim().length > 0 && name.length <= 512 && !/[\x00-\x1f]/.test(name)
}

async function localMode(id, cfg, signal) {
  if (id === 'oscar') {
    const port = Number(process.env.OSCAR_LLAMAPORT)
    const model = process.env.OSCAR_LLAMAMODEL
    const direct = !process.env.OSCAR_LLAMAPORT
    const ready = validModelName(model) && (direct || (Number.isInteger(port) && port > 0 && port <= 65535))
    return mode('local', 'llama.cpp', ready, ready ? (direct ? 'Exécution locale directe, sans serveur.' : 'Modèle chargé sur cet ordinateur.') :
      'Charge un modèle GGUF dans OSCAR Local.', ready ? [model] : [])
  }
  const ollama = id === 'ollama'
  const server = localHosts[id]
  const url = server + (ollama ? '/api/tags' : '/v1/models')
  try {
    const json = await request(cfg.name, url, bearer(keyOf(cfg)), null, signal)
    const list = ollama
      ? json.models.filter(isLocalTag).map(tag => tag.name || tag.model)
      : json.data.map(tag => tag?.id)
    const models = [...new Set(list.filter(validModelName))]
    return mode('local', 'Serveur local', Boolean(models.length), models.length
      ? server + ' · ' + models.length + ' modèle(s)'
      : 'Aucun modèle local disponible. Charge un modèle dans ' + cfg.name + '.', models)
  } catch (e) {
    const detail = e.message?.includes('HTTP 401') ? 'Authentification requise sur ' + server + '.'
      : 'Démarre le serveur ' + cfg.name + ' sur ' + server + '.'
    return mode('local', 'Serveur local', false, detail, [])
  }
}

export async function providers() {
  const desktops = desktopInventory()
  return Promise.all(Object.entries(providersById).map(async ([id, cfg]) => {
    const modes = []
    if (cfg.models) {
      const ready = Boolean(keyOf(cfg))
      let detail = ready ? 'Clé renseignée. Accès vérifié au premier appel.' : 'Ajoute ' + cfg.keyEnv + '.'
      if (clients[id]) modes.push(accountMode(id))
      modes.push(mode('api', 'API', ready, detail, cfg.models))
      if (cfg.cli && id !== 'openai') modes.push(cliMode(id, cfg, executable(cfg.cli)))
    } else modes.push(await localMode(id, cfg, AbortSignal.timeout(1400)))
    return { id, name: cfg.name, modes, keyEnv: cfg.keyEnv || null, ...desktops[id] }
  }))
}

const maxTokens = 4096
const messages = prompt => [{ role: 'user', content: prompt }]
const geminiOptions = { store: false, generation_config: { max_output_tokens: maxTokens } }
const joinText = (content, kind = 'text') => Array.isArray(content)
  ? content.filter(block => block?.type === kind && typeof block.text === 'string').map(block => block.text).join('\n')
  : ''

async function cloudAnswer(id, cfg, model, prompt, signal, json) {
  const key = keyOf(cfg)
  if (!key) throw new Error(cfg.name + ' · ajoute ' + cfg.keyEnv + '.')
  const post = async (url, body, headers = bearer(key)) => {
    const data = await request(cfg.name, url, headers, body, signal)
    if ((id === 'muse' || id === 'genspark') && JSON.stringify(data).includes(key))
      throw new Error(cfg.name + ' · réponse refusée, contenu confidentiel.')
    return data
  }
  if (id === 'openai' || id === 'muse') {
    const api = id === 'openai' ? 'https://api.openai.com' : 'https://api.meta.ai'
    const result = await post(api + '/v1/responses', {
      model, input: prompt, max_output_tokens: maxTokens, store: false,
      ...(json ? { text: { format: { type: 'json_object' } } } : {})
    })
    if (result.status === 'incomplete') throw truncated(cfg.name)
    if (!Array.isArray(result.output)) return ''
    return result.output.filter(item => item?.type === 'message')
      .map(item => joinText(item.content, 'output_text')).join('\n')
  }
  if (id === 'claude') {
    const result = await post('https://api.anthropic.com/v1/messages',
      { model, max_tokens: maxTokens, messages: messages(prompt) },
      { 'x-api-key': key, 'anthropic-version': '2023-06-01' })
    if (result.stop_reason === 'max_tokens') throw truncated(cfg.name)
    return joinText(result.content)
  }
  if (id === 'gemini') {
    const result = await post('https://generativelanguage.googleapis.com/v1beta/interactions',
      { model, input: prompt, ...geminiOptions }, { 'x-goog-api-key': key, 'Api-Revision': '2026-05-20' })
    if (result.status === 'incomplete') throw truncated(cfg.name)
    if (!Array.isArray(result.steps)) return ''
    return joinText(result.steps.findLast(step => step?.type === 'model_output')?.content)
  }
  const url = {
    genspark: 'https://www.genspark.ai/api/v1/chat/completions',
    mistral: 'https://api.mistral.ai/v1/chat/completions',
    deepseek: 'https://api.deepseek.com/chat/completions'
  }[id]
  if (!url) throw new Error('Fournisseur inconnu.')
  return chatText(cfg.name, await post(url, { model, messages: messages(prompt), max_tokens: maxTokens,
    ...(json ? { response_format: { type: 'json_object' } } : {}) }))
}

function truncated(name) {
  return new Error(name + ' · réponse interrompue à la limite du modèle. Découpe la tâche.')
}
function chatText(name, result) {
  const choice = result.choices?.[0]
  if (choice?.finish_reason === 'length') throw truncated(name)
  const text = choice?.message?.content
  return typeof text === 'string' ? text : joinText(text)
}

async function localAnswer(id, cfg, model, prompt, signal, json) {
  // Relire la liste avant envoi évite les modèles cloud ou changés entre deux sessions.
  const current = await localMode(id, cfg, AbortSignal.any([signal, AbortSignal.timeout(3500)]))
  signal.throwIfAborted()
  if (!current.ready) throw new Error(current.detail)
  if (!current.models.includes(model)) throw new Error(cfg.name + ' · modèle local indisponible. Actualise la liste.')
  if (id === 'oscar' && !process.env.OSCAR_LLAMAPORT) {
    return (await import('./engine.mjs')).completeLocal({model, prompt, signal})
  }
  if (id === 'ollama') {
    const result = await request(cfg.name, localHosts.ollama + '/api/chat', {}, {
      model, messages: messages(prompt), stream: false, options: { num_predict: 2048 },
      ...(json ? { format: 'json' } : {})
    }, signal)
    if (result.done_reason === 'length') throw truncated(cfg.name)
    if (result.done === false) throw new Error(cfg.name + ' · réponse du service invalide.')
    return result.message?.content
  }
  const host = id === 'oscar' ? 'http://127.0.0.1:' + Number(process.env.OSCAR_LLAMAPORT) : localHosts.lmstudio
  const token = id === 'oscar' ? process.env.OSCAR_LLAMATOKEN : keyOf(cfg)
  return chatText(cfg.name, await request(cfg.name, host + '/v1/chat/completions', bearer(token), {
    model, messages: messages(prompt), max_tokens: 2048, stream: false,
    ...(json && id === 'oscar' ? { response_format: { type: 'json_object' } } : {})
  }, signal))
}

function cliEnvironment() {
  const allowed = ['HOME', 'USER', 'PATH', 'SystemRoot', 'SYSTEMROOT', 'WINDIR', 'USERPROFILE', 'APPDATA',
    'LOCALAPPDATA', 'ProgramFiles', 'TMP', 'TMPDIR', 'TEMP', 'LANG', 'LC_ALL', 'SHELL', 'PATHEXT']
  return Object.fromEntries(allowed.filter(k => process.env[k]).map(k => [k, process.env[k]]))
}

let authorizing=false
export async function authorizeAgent(id){
  if(authorizing||!['openai','claude','gemini','mistral'].includes(id)||!accountMode(id).ready)throw Error('Client non disponible.')
  authorizing=true
  try {
    const {authorizeClient}=await import('./accounts.mjs')
    const env=cliEnvironment()
    if(process.platform==='linux')for(const k of ['XDG_RUNTIME_DIR','DBUS_SESSION_BUS_ADDRESS','WAYLAND_DISPLAY','DISPLAY','XAUTHORITY']){
      if(process.env[k])env[k]=process.env[k]
    }
    return await authorizeClient({id,binary:executable(clients[id].command),env,activeProcesses,signal:AbortSignal.timeout(180000)})
  }finally{authorizing=false}
}

function cliArgs(id, model, account = false) {
  if (id === 'openai') {
    const disabled = ['shell_tool', 'apps', 'plugins', 'view_image', 'hooks', 'multi_agent', 'memories',
      'browser_use', 'computer_use', 'image_generation', 'in_app_browser', 'js_repl', 'code_mode']
    return ['exec', '--ignore-user-config', '--skip-git-repo-check', '--ephemeral', '--json',
      '--sandbox', 'read-only', '-c', 'approval_policy="never"', '-c', 'web_search="disabled"',
      ...disabled.flatMap(k => ['-c', 'features.' + k + '=false']),
      ...(model === 'default' ? [] : ['--model', model]), '-']
  }
  if (id === 'claude') return ['-p', ...(account ? [] : ['--bare']), '--restricted', '--tools', '', '--strict-mcp-config',
    '--disable-slash-commands', '--no-session-persistence', '--settings', '{"disableAllHooks":true}',
    ...(model === 'default' ? [] : ['--model', model]), '--output-format', 'text']
  if (id === 'gemini') return ['generate', '--stdin', '--model', model, '--body', JSON.stringify(geminiOptions)]
  if (id === 'mistral') return ['--model', 'oscar', '--disabled-tools', '*', '--max-turns', '1', '--output', 'text', '-p']
  throw new Error('Client non pris en charge.')
}

async function cliAnswer(id, cfg, model, prompt, signal, account = false) {
  const binary = executable(account ? clients[id].command : cfg.cli)
  const info = account ? accountMode(id) : cliMode(id, cfg, binary)
  if (!info.ready) throw new Error(info.detail)
  const env = cliEnvironment()
  if (!account && keyOf(cfg) && id !== 'openai') env[cfg.keyEnv] = keyOf(cfg)
  const cwd = await mkdtemp(join(tmpdir(), 'oscar-ia-'))
  let running
  try {
    if (account) {
      const task = {binary,model,prompt,signal,cwd,env,activeProcesses}
      if (id === 'gemini') return await (await import('./gemini.mjs')).geminiAnswer(task)
      if (id === 'deepseek') return await (await import('./deepseek.mjs')).deepseekAnswer(task)
      if (id === 'mistral') {
        if (process.platform === 'linux') for (const k of ['XDG_RUNTIME_DIR','DBUS_SESSION_BUS_ADDRESS']) {
          if (process.env[k]) env[k] = process.env[k]
        }
        return await (await import('./mistral.mjs')).mistralAnswer(task)
      }
    }
    if (id === 'mistral') {
      env.VIBE_HOME = cwd
      await writeFile(join(cwd, 'config.toml'), [
        'disabled_tools = ["*"]', 'disabled_skills = ["*"]', 'outside_workdir = "deny"',
        'enable_model_catalog = false', '[[models]]', 'provider = "mistral"', 'alias = "oscar"',
        'name = ' + JSON.stringify(model)
      ].join('\n'), { mode: 0o600 })
    }
    signal.throwIfAborted()
    const execution = runFile(binary, cliArgs(id, model, account), {
      cwd, env, signal, encoding: 'utf8', windowsHide: true, maxBuffer: byteLimit, killSignal: 'SIGKILL'
    })
    running = execution.child
    activeProcesses.add(running)
    running.stdin?.on('error', () => {}).end(prompt)
    const { stdout } = await execution
    if (id !== 'openai') return stdout
    const events = stdout.trim().split(/\r?\n/).map(line => JSON.parse(line))
    if (events.some(event => event.type === 'turn.failed') || events.at(-1)?.type === 'error') throw Error()
    return events.findLast(event => event.type === 'item.completed' && event.item?.type === 'agent_message')?.item.text
  } catch (error) {
    signal.throwIfAborted()
    if (account && ((id === 'gemini' && error.oscarGeminiDiagnostic === true) ||
        (id === 'deepseek' && error.oscarDeepseekDiagnostic === true) ||
        (id === 'mistral' && error.oscarVibeDiagnostic === true))) throw error
    if (account && id === 'claude') throw new Error('Claude Code · vérifie ton compte et utilise la version 2.1.248 ou ultérieure.')
    if (account) throw new Error(info.name + ' · connexion non vérifiée. Vérifie le compte et la version du client, puis relance le test dans Oscar.')
    throw new Error(info.name + ' · requête impossible. Vérifie ta connexion, le modèle et la version du client.')
  } finally {
    activeProcesses.delete(running)
    await rm(cwd, { force: true, recursive: true, maxRetries: 2 }).catch(() => {})
  }
}

export async function ask({ id, mode, model, prompt, signal, json = false }) {
  if (typeof id !== 'string' || !Object.hasOwn(providersById, id)) throw new Error('Fournisseur inconnu.')
  const cfg = providersById[id]
  if (typeof prompt !== 'string' || !prompt.trim()) throw new Error('Demande vide.')
  if (id === 'genspark' && (!model || model === 'default')) {
    throw new Error('Genspark Router · indique l’identifiant exact du modèle.')
  }
  if (!validModelName(model) ||
    (cfg.models && !/^[a-zA-Z0-9][a-zA-Z0-9:._/-]{0,159}$/.test(model))) throw new Error('Modèle invalide.')
  const timer = AbortSignal.timeout(240000)
  const stop = signal ? AbortSignal.any([signal, timer]) : timer
  stop.throwIfAborted()
  let text
  try {
    if (mode === 'api' && cfg.models) text = await cloudAnswer(id, cfg, model, prompt, stop, json)
    else if (mode === 'local' && !cfg.models) text = await localAnswer(id, cfg, model, prompt, stop, json)
    else if (mode === 'account' && clients[id] && id !== 'openai') text = await cliAnswer(id, cfg, model, prompt, stop, true)
    else if (mode === 'cli' && cfg.cli) text = await cliAnswer(id, cfg, model, prompt, stop, id === 'openai')
    else throw new Error('Mode non disponible pour ' + cfg.name + '.')
  } catch (error) {
    if (timer.aborted && !signal?.aborted) throw new Error(cfg.name + ' · délai de quatre minutes dépassé.')
    throw error
  }
  stop.throwIfAborted()
  if (typeof text !== 'string' || !text.trim()) throw new Error(cfg.name + ' · aucune réponse textuelle.')
  return text.trim()
}
