// Mistral's documented ACP interface, distinct from Vibe Desktop and vibe -p.
// https://docs.mistral.ai/vibe/code/use-vibe-in-other-ides
// https://agentclientprotocol.com/protocol/v1/prompt-turn
import {join} from 'node:path'
import {spawn} from 'node:child_process'
import {writeFile} from 'node:fs/promises'

// The caller supplies an empty temporary directory and removes it on exit.
// Vibe handles authentication itself. Never open a browser, import a profile,
// accept tool requests or pass Oscar's keys into this subprocess.
const config = `strict_config = true
disabled_tools = ["*"]
disabled_skills = ["*"]
outside_workdir = "deny"
enable_auto_approve = false
enable_connectors = false
enable_mcp = false
enable_subagents = false
enable_file_autocomplete = false
enable_update_checks = false
enable_telemetry = false
[session_logging]
enabled = false
generate_titles = false
`
const unavailable = 'Vibe ACP · vérifie la version du client et la connexion de ton compte Mistral.'
const denied = 'Vibe ACP · demande d’outil refusée. Seules les réponses en texte sont acceptées.'

export async function mistralAnswer({binary,model,prompt,signal,cwd,env,activeProcesses}) {
  if (model !== 'default') throw new Error('Vibe ACP · sélectionne le modèle « default ».')
  signal.throwIfAborted()
  await writeFile(join(cwd,'config.toml'),config,{mode:0o600,flag:'wx'})
  signal.throwIfAborted()
  const processEnv = {VIBE_HOME:cwd, VIBE_TOKEN_STORE:'keyring', VIBE_STRICT_CONFIG:'1'}
  for (const key of ['PATH','HOME','USER','TMPDIR','LANG','LC_ALL','DBUS_SESSION_BUS_ADDRESS','XDG_RUNTIME_DIR']) {
    if (env[key]) processEnv[key] = env[key]
  }
  return new Promise((resolve,reject) => {
    let child
    try {
      child = spawn(binary,[],{cwd,env:processEnv,stdio:['pipe','pipe','ignore'],windowsHide:true})
    } catch { reject(new Error(unavailable));return }
    activeProcesses.add(child)
    let id = 0, session, response = '', buffer = '', size = 0, finished = false
    const finish = (error) => {
      if (finished) return
      finished = true
      signal.removeEventListener('abort',cancel)
      child.stdin.destroy()
      child.stdout.destroy()
      if (child.exitCode === null && !child.killed) child.kill('SIGKILL')
      activeProcesses.delete(child)
      if (error) reject(error)
      else resolve(response.trim())
    }
    const fail = () => finish(new Error(unavailable))
    const cancel = () => finish(signal.reason || new Error(unavailable))
    const send = (method,params) => {
      child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++id,method,params})+'\n')
    }
    function receive(message) {
      if (message?.jsonrpc !== '2.0') return fail()
      if (message.method) {
        // ACP server requests (including permissions, terminal and filesystem)
        // are never serviced. Do not retain or render thought notifications.
        if ('id' in message) return finish(new Error(denied))
        if (message.method !== 'session/update') return
        const update = message.params?.update
        if (['tool_call','tool_call_update','subagent_update'].includes(update?.sessionUpdate)) return finish(new Error(denied))
        if (id === 3 && message.params?.sessionId === session && update?.sessionUpdate === 'agent_message_chunk' &&
            update.content?.type === 'text' && typeof update.content.text === 'string') response += update.content.text
        return
      }
      if (message.id !== id) return fail()
      if (message.error?.code === -32000) {
        // ACP authentication required. Never forward provider messages or data.
        const error = new Error('Vibe ACP · connecte ton compte Mistral dans Vibe Code, puis relance le test dans Oscar.')
        error.oscarVibeDiagnostic = true
        return finish(error)
      }
      if (message.error || !message.result) return fail()
      const {result} = message
      if (id === 1 && result.protocolVersion === 1) return send('session/new',{cwd,mcpServers:[]})
      if (id === 2 && typeof result.sessionId === 'string' && result.sessionId.trim()) {
        session = result.sessionId
        return send('session/prompt',{sessionId:session,prompt:[{type:'text',text:'Oscar IA\n'+prompt}]})
      }
      if (id === 3 && result.stopReason === 'end_turn' && response.trim()) return finish()
      fail()
    }
    child.once('error',fail)
    child.once('close',fail)
    child.stdin.on('error',fail)
    child.stdout.on('error',fail)
    child.stdout.setEncoding('utf8').on('data',chunk=>{
      size += Buffer.byteLength(chunk)
      if (size > 3 * 1024 * 1024) return fail()
      buffer += chunk
      let pos
      while (!finished && (pos=buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0,pos).trim()
        buffer = buffer.slice(pos+1)
        if (!line) continue
        try {receive(JSON.parse(line))} catch {fail()}
      }
    })
    signal.addEventListener('abort',cancel,{once:true})
    if (signal.aborted) return cancel()
    send('initialize',{protocolVersion:1,clientCapabilities:{},clientInfo:{name:'oscar-ia',version:'2.0.0-beta.10'}})
  })
}
