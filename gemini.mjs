// One project task per invocation of the unmodified Antigravity client.
// https://antigravity.google/docs/cli/headless/
// https://antigravity.google/docs/permissions/?tab=cli
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'

const runFile = promisify(execFile)
const denied = ['read_file', 'write_file', 'read_url', 'execute_url', 'command', 'unsandboxed', 'mcp']
const settings = JSON.stringify({
  agentMode: '', toolPermission: 'strict', allowNonWorkspaceAccess: false,
  permissions: {allow: [], ask: [], deny: denied.map(action => action + '(*)')},
  modelProvider: '', showThinking: false, useG1Credits: false
})
const environment = new Set(['HOME','USER','PATH','SYSTEMROOT','WINDIR','USERPROFILE','APPDATA',
  'LOCALAPPDATA','PROGRAMFILES','TMP','TMPDIR','TEMP','LANG','LC_ALL','SHELL','PATHEXT'])

function diagnostic(detail) {
  // Never surface raw stdout, stderr, local paths, account names or prompts.
  let message = 'Gemini · vérifie la connexion à Antigravity, le modèle et la version du client agy.'
  if (/listen tcp[^\n]*bind:|EADDRINUSE|EACCES[^\n]*listen/i.test(detail)) {
    message = 'Gemini · Antigravity ne peut pas ouvrir son port local. Vérifie les restrictions réseau de cet environnement.'
  } else if (/authentication required|unauthenticated|login required|not logged in|please (?:sign|log) in|please authenticate|sign.in required|no credentials/i.test(detail)) {
    message = 'Gemini · connecte ton compte Google à Antigravity, puis relance le test dans Oscar.'
  } else if (/quota|rate limit|resource.exhausted|\b429\b/i.test(detail)) {
    message = 'Gemini · limite de requêtes atteinte. Réessaie plus tard.'
  } else if (/unknown flag|flag provided but not defined|unrecognized option|invalid value.*settings/i.test(detail)) {
    message = 'Gemini · mets à jour le client Antigravity pour utiliser le mode sans outils.'
  } else if (/empty-output/.test(detail)) {
    message = 'Gemini · Antigravity n’a pas renvoyé de réponse finale. Vérifie sa version et sa connexion.'
  }
  return Object.assign(new Error(message), {oscarGeminiDiagnostic:true})
}

export async function geminiAnswer({binary, model = 'default', prompt, signal, cwd, env, activeProcesses}) {
  signal.throwIfAborted()
  if (typeof model !== 'string' || !/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,159}$/.test(model)) {
    throw new Error('Modèle invalide.')
  }
  // With stream-json a single user event on stdin starts one headless turn.
  // Never send the prompt through argv or fall back to interactive mode.
  const args = ['--input-format','stream-json','--output-format','stream-json',
    '--disable-slash-commands','--sandbox','--settings',settings]
  if (model !== 'default') args.push('--model', model)
  const input = JSON.stringify({event:'user', message:{content:prompt}}) + '\n'
  const safeEnv = Object.fromEntries(Object.entries(env).filter(([k])=>environment.has(k.toUpperCase())))
  let child
  try {
    const run = runFile(binary,args,{cwd, env:safeEnv, signal, encoding:'utf8', windowsHide:true,
      killSignal:'SIGKILL', maxBuffer:3 * 1024 * 1024})
    child = run.child
    activeProcesses.add(child)
    child.stdin?.on('error',()=>{}).end(input)
    const {stdout,stderr} = await run
    signal.throwIfAborted()
    let result
    for (const line of stdout.split(/\r?\n/)) {
      if (!line.trim()) continue
      const event = JSON.parse(line)
      if (event.event === 'step_update' && event.step_update?.step_type === 'tool') throw Error()
      if (event.event !== 'result') continue
      if (result) throw Error()
      if (event.result?.status !== 'SUCCESS') throw diagnostic(event.result?.error || stderr)
      if (typeof event.result.response !== 'string' || !event.result.response.trim()) throw diagnostic(stderr+'\nempty-output')
      result = event.result.response.trim()
    }
    if (!result) throw diagnostic(stderr+'\nempty-output')
    return result
  } catch (error) {
    signal.throwIfAborted()
    if (error.oscarGeminiDiagnostic === true) throw error
    throw diagnostic(error.stderr || '')
  } finally {
    activeProcesses.delete(child)
  }
}
