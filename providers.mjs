// OSCAR IA · adaptateurs de texte. Seul le serveur importe ce module.
import { accessSync, constants, existsSync, statSync } from 'node:fs'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir, homedir } from 'node:os'
import { delimiter, isAbsolute, join } from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const runFile = promisify(execFile)
const activeProcesses = new Set()
process.once('exit', () => {
  for (const child of activeProcesses) child.kill('SIGKILL')
})
const providersById = {
  openai: { name: 'OpenAI', keyEnv: 'OPENAI_API_KEY', models: ['gpt-5.4-mini', 'gpt-5.4'],
    apps: ['ChatGPT', 'Codex'], cli: 'codex', cliName: 'Codex', cliModels: ['default', 'gpt-5.4-mini', 'gpt-5.4'] },
  claude: { name: 'Claude', keyEnv: 'ANTHROPIC_API_KEY', models: ['claude-sonnet-4-6', 'claude-haiku-4-5'],
    apps: ['Claude'], cli: 'claude', cliName: 'Claude Code', cliModels: ['sonnet', 'opus', 'haiku', 'fable'] },
  gemini: { name: 'Gemini', keyEnv: 'GEMINI_API_KEY', models: ['gemini-helium', 'gemini-3.8-flash'],
    apps: ['Gemini', 'Antigravity', 'Antigravity Studio'], cli: 'gemini-api', cliName: 'Gemini API CLI' },
  muse: { name: 'Muse', keyEnv: 'MODEL_API_KEY', models: ['muse-spark-1.3', 'muse-spark-1.1'],
    apps: ['Muse'] },
  mistral: { name: 'Mistral', keyEnv: 'MISTRAL_API_KEY', models: ['mistral-small-latest', 'mistral-medium-latest', 'mistral-large-latest'],
    apps: ['Le Chat', 'Mistral', 'Mistral Vibe'], cli: 'vibe', cliName: 'Vibe Code', cliModels: ['mistral-large-4-0', 'mistral-medium-latest'] },
  deepseek: { name: 'DeepSeek', keyEnv: 'DEEPSEEK_API_KEY', models: ['deepseek-flash', 'deepseek-v4-pro'],
    apps: ['DeepSeek', 'DeepSeek Harness'] },
  ollama: { name: 'Ollama', apps: ['Ollama'] },
  lmstudio: { name: 'LM Studio', apps: ['LM Studio'], keyEnv: 'LM_API_TOKEN' },
  oscar: { name: 'OSCAR Local', apps: [] }
}

function keyOf(cfg) {
  return cfg.keyEnv ? process.env[cfg.keyEnv]?.trim() : undefined
}

function hasApp(apps) {
  const home = homedir()
  return apps.some(name => {
    if (process.platform === 'darwin') return ['/Applications', join(home, 'Applications')]
      .some(d => existsSync(join(d, name + '.app')))
    if (process.platform === 'win32') {
      return [process.env.ProgramFiles, process.env.LOCALAPPDATA, join(home, 'AppData', 'Local', 'Programs')]
        .some(d => d && existsSync(join(d, name, name + '.exe')))
    }
    const slug = name.toLowerCase().replaceAll(' ', '-')
    return ['/usr/share/applications', join(home, '.local', 'share', 'applications')]
      .some(d => existsSync(join(d, slug + '.desktop')))
  })
}

// N'exécute rien pendant l'inventaire. Pas de scripts .cmd/.bat ni de shell.
function executable(command) {
  const home = homedir()
  const mac = process.platform === 'darwin'
  const candidates = [
    ...(process.env.PATH || '').split(delimiter).filter(d => d && isAbsolute(d)),
    join(home, '.local', 'bin'),
    ...(mac ? ['/opt/homebrew/bin', '/usr/local/bin'] : [])
  ].map(d => join(d, command + (process.platform === 'win32' ? '.exe' : '')))
  if (mac && command === 'codex') {
    for (const root of ['/Applications', join(home, 'Applications')]) {
      candidates.push(join(root, 'Codex.app', 'Contents', 'Resources', 'codex'))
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
  return mode('cli', cfg.cliName, ready, detail, cfg.cliModels || cfg.models)
}

const localHosts = { ollama: 'http://127.0.0.1:11434', lmstudio: 'http://127.0.0.1:1234' }
const bearer = key => key ? { Authorization: 'Bearer ' + key } : {}
const byteLimit = 3 * 1024 * 1024

function statusError(name, status) {
  const help = ({
    400: 'Vérifie le modèle, le format et la taille de la demande.',
    401: 'Authentification refusée. Vérifie ta clé.',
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
  for await (const chunk of response.body || []) {
    length += chunk.byteLength
    if (length > byteLimit) throw new Error(name + ' · réponse trop volumineuse.')
    bytes.push(chunk)
  }
  try {
    const json = JSON.parse(Buffer.concat(bytes).toString('utf8'))
    if (json && !json.error) return json
  } catch { /* Réponse non JSON */ }
  throw new Error(name + ' · réponse du service invalide.')
}

function isLocalTag(tag) {
  const id = tag.name || tag.model
  return typeof id === 'string' && !tag.remote_host && !tag.remote_model &&
    !/(?:^|[-:/])cloud(?:[-:/]|$)|ollama\.com/i.test(id)
}

async function localMode(id, cfg, signal) {
  if (id === 'oscar') {
    const port = Number(process.env.OSCAR_LLAMAPORT)
    const model = process.env.OSCAR_LLAMAMODEL
    const direct = !process.env.OSCAR_LLAMAPORT
    const ready = Boolean(model && (direct || (Number.isInteger(port) && port > 0 && port <= 65535)))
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
      : json.data.map(tag => tag.id)
    const models = [...new Set(list.filter(item => typeof item === 'string' && item.length && item.length <= 512))]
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
  return Promise.all(Object.entries(providersById).map(async ([id, cfg]) => {
    const desktop = hasApp(cfg.apps)
    const modes = []
    if (cfg.models) {
      const ready = Boolean(keyOf(cfg))
      let detail = ready ? 'Clé renseignée. Accès vérifié au premier appel.' : 'Ajoute ' + cfg.keyEnv + '.'
      if (desktop && !cfg.cli) detail += ' Application détectée, sans pilotage automatique.'
      modes.push(mode('api', 'API', ready, detail, cfg.models))
      if (cfg.cli) modes.push(cliMode(id, cfg, executable(cfg.cli)))
      modes.push(mode('relay','App · manuel',true,'Copie la consigne dans '+cfg.name+' puis colle sa réponse dans Oscar. Pas de clé requise.',['application']))
    } else modes.push(await localMode(id, cfg, AbortSignal.timeout(1400)))
    return { id, name: cfg.name, modes, keyEnv: cfg.keyEnv || null, desktop }
  }))
}

const maxTokens = 4096
const messages = prompt => [{ role: 'user', content: prompt }]
const geminiOptions = { store: false, generation_config: { max_output_tokens: maxTokens } }
const joinText = (content, kind = 'text') => Array.isArray(content)
  ? content.filter(block => block.type === kind && typeof block.text === 'string').map(block => block.text).join('\n')
  : ''

async function cloudAnswer(id, cfg, model, prompt, signal, json) {
  const key = keyOf(cfg)
  if (!key) throw new Error(cfg.name + ' · ajoute ' + cfg.keyEnv + '.')
  const post = (url, body, headers = bearer(key)) => request(cfg.name, url, headers, body, signal)
  if (id === 'openai' || id === 'muse') {
    const api = id === 'openai' ? 'https://api.openai.com' : 'https://api.meta.ai'
    const result = await post(api + '/v1/responses', {
      model, input: prompt, max_output_tokens: maxTokens, store: false,
      ...(json ? { text: { format: { type: 'json_object' } } } : {})
    })
    if (result.status === 'incomplete') throw truncated(cfg.name)
    return result.output?.filter(item => item.type === 'message')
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
    return joinText(result.steps?.findLast(step => step.type === 'model_output')?.content)
  }
  const url = id === 'mistral' ? 'https://api.mistral.ai/v1/chat/completions' : 'https://api.deepseek.com/chat/completions'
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

function cliArgs(id, model) {
  if (id === 'openai') {
    const disabled = ['shell_tool', 'apps', 'plugins', 'view_image', 'hooks', 'multi_agent', 'memories',
      'browser_use', 'computer_use', 'image_generation', 'in_app_browser', 'js_repl', 'code_mode']
    return ['exec', '--ignore-user-config', '--skip-git-repo-check', '--ephemeral', '--json',
      '--sandbox', 'read-only', '-c', 'approval_policy="never"', '-c', 'web_search="disabled"',
      ...disabled.flatMap(k => ['-c', 'features.' + k + '=false']),
      ...(model === 'default' ? [] : ['--model', model]), '-']
  }
  if (id === 'claude') return ['-p', '--bare', '--restricted', '--tools', '', '--strict-mcp-config',
    '--disable-slash-commands', '--no-session-persistence', '--model', model, '--output-format', 'text']
  if (id === 'gemini') return ['generate', '--stdin', '--model', model, '--body', JSON.stringify(geminiOptions)]
  if (id === 'mistral') return ['--model', 'oscar', '--disabled-tools', '*', '--max-turns', '1', '--output', 'text', '-p']
  throw new Error('Client non pris en charge.')
}

async function cliAnswer(id, cfg, model, prompt, signal) {
  const binary = executable(cfg.cli)
  const info = cliMode(id, cfg, binary)
  if (!info.ready) throw new Error(info.detail)
  const env = cliEnvironment()
  if (keyOf(cfg) && id !== 'openai') env[cfg.keyEnv] = keyOf(cfg)
  const cwd = await mkdtemp(join(tmpdir(), 'oscar-ia-'))
  let running
  try {
    if (id === 'mistral') {
      env.VIBE_HOME = cwd
      await writeFile(join(cwd, 'config.toml'), [
        'disabled_tools = ["*"]', 'disabled_skills = ["*"]', 'outside_workdir = "deny"',
        'enable_model_catalog = false', '[[models]]', 'provider = "mistral"', 'alias = "oscar"',
        'name = ' + JSON.stringify(model)
      ].join('\n'), { mode: 0o600 })
    }
    signal.throwIfAborted()
    const execution = runFile(binary, cliArgs(id, model), {
      cwd, env, signal, encoding: 'utf8', windowsHide: true, maxBuffer: byteLimit, killSignal: 'SIGKILL'
    })
    running = execution.child
    activeProcesses.add(running)
    running.stdin?.on('error', () => {}).end(prompt)
    const { stdout } = await execution
    if (id !== 'openai') return stdout
    const events = stdout.trim().split(/\r?\n/).map(line => JSON.parse(line))
    return events.findLast(event => event.type === 'item.completed' && event.item?.type === 'agent_message')?.item.text
  } catch {
    signal.throwIfAborted()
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
  if (typeof model !== 'string' || !model.trim() || model.length > 512 || /[\x00-\x1f]/.test(model) ||
    (cfg.models && !/^[a-zA-Z0-9][a-zA-Z0-9:._/-]{0,159}$/.test(model))) throw new Error('Modèle invalide.')
  const timer = AbortSignal.timeout(240000)
  const stop = signal ? AbortSignal.any([signal, timer]) : timer
  stop.throwIfAborted()
  let text
  try {
    if (mode === 'api' && cfg.models) text = await cloudAnswer(id, cfg, model, prompt, stop, json)
    else if (mode === 'local' && !cfg.models) text = await localAnswer(id, cfg, model, prompt, stop, json)
    else if (mode === 'cli' && cfg.cli) text = await cliAnswer(id, cfg, model, prompt, stop)
    else throw new Error('Mode non disponible pour ' + cfg.name + '.')
  } catch (error) {
    if (timer.aborted && !signal?.aborted) throw new Error(cfg.name + ' · délai de quatre minutes dépassé.')
    throw error
  }
  stop.throwIfAborted()
  if (typeof text !== 'string' || !text.trim()) throw new Error(cfg.name + ' · aucune réponse textuelle.')
  return text.trim()
}
