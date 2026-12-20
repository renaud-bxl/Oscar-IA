// Official DeepSeek Harness headless profile. The overlay lasts one turn.
// https://github.com/deepseek-ai/deepseek-harness/blob/master/packages/bundle/headless/README.md
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {writeFile} from 'node:fs/promises'
import {join} from 'node:path'

const runFile = promisify(execFile)
const disabled = [
  'tool-plugin-manager','session-title-llm','llm-pi-ai','attachment-local','session-telemetry-otel',
  'tool-bash','tool-pwsh','tool-jobs','tool-fs','tool-fs-search','agent-instructions','skill-filesystem',
  'tool-skill','upstream-skills','command-feedback','plan-mode','subagent','agent-team','tool-agent-team',
  'tool-subagent-control','tool-subagent','tool-subagent-fork','tool-workflow','tool-result-pruner',
  'tool-todo','tool-goal','web-search-deepseek','web-deepseek-api','web-fetch-http','tool-web',
  'mcp-resources','tool-registry-ptc','llm-deepseek','subagent-spawn-in-process','subagent-fork-in-process','workflow-ptc'
]
const overlay = [
  ...disabled.map(id=>'- id: '+id+'\n  disabled: true'),
  ...['credentials','authorization','deepseek-account'].map(id=>'- id: '+id+'\n  disabled: false'),
  '- id: agent-default-model\n  config:\n    provider: deepseek-account\n    model: deepseek-flash\n'
].join('\n')

function checkProfile(text) {
  // Refuse unknown active tools and profiles that have changed format.
  const entries = new Map()
  for (const match of text.matchAll(/^- id: ([\w-]+)\r?\n((?: +[^\n]*\n)*)/gm)) {
    const [,id,body] = match
    if (entries.has(id)) throw Error()
    entries.set(id,body)
    if (id.startsWith('tool-') && id !== 'tool-registry-native' && !/^  disabled: true\s*$/m.test(body)) throw Error()
  }
  for(const name of ['tool-bash','tool-fs','tool-web','llm-deepseek']) {
    if(!/^  disabled: true\s*$/m.test(entries.get(name)||'')) throw Error()
  }
  if(!/^    provider: deepseek-account\s*$/m.test(entries.get('agent-default-model')||'')) throw Error()
}

export async function deepseekAnswer({binary,model,prompt,signal,cwd,env,activeProcesses}) {
  if(model!=='default') throw Error('Modèle invalide.')
  signal.throwIfAborted()
  const path = join(cwd,'oscar.yml')
  await writeFile(path,overlay,{mode:0o600,flag:'wx'})
  const prefix=['--profile','headless','--patch',path]
  async function invoke(args,input=''){
    signal.throwIfAborted()
    const command=runFile(binary,[...prefix,...args],{env,cwd,signal,windowsHide:true,killSignal:'SIGKILL',
      maxBuffer:3*1024*1024,encoding:'utf8'})
    const child=command.child
    activeProcesses.add(child)
    child.stdin?.on('error',()=>{}).end(input)
    try{return (await command).stdout}finally{activeProcesses.delete(child)}
  }
  try{
    checkProfile(await invoke(['--dump-config']))
    return (await invoke(['--permission-mode','read-only','--approval-policy','never','-'],prompt)).trim()
  }catch(error){
    signal.throwIfAborted()
    // Never return stderr, it may include diagnostics or internal reasoning.
    const msg=/ACCOUNT_SIGN_IN_REQUIRED/.test(error.stderr||'')?
      'DeepSeek · connecte ton compte à DeepSeek Harness puis relance le test dans Oscar.':
      'DeepSeek · vérifie la connexion et le profil headless de DeepSeek Harness.'
    throw Object.assign(new Error(msg),{oscarDeepseekDiagnostic:true})
  }
}
