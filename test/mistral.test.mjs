import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, writeFile, rm} from 'node:fs/promises'
import {join} from 'node:path'
import {tmpdir} from 'node:os'
import {mistralAnswer} from '../mistral.mjs'

const options = {skip: process.platform === 'win32'}
async function fixture(t,prompt) {
  const cwd = await mkdtemp(join(tmpdir(),'oscar-vibe-'))
  t.after(()=>rm(cwd,{recursive:true,force:true}))
  const binary = join(cwd,'vibe-acp')
  const activeProcesses = new Set()
  await writeFile(binary,`#!/usr/bin/env node
const assert = require('node:assert/strict')
const fs = require('node:fs')
const config = fs.readFileSync(process.env.VIBE_HOME+'/config.toml','utf8')
assert.ok(config.includes('disabled_tools = ["*"]') && config.includes('enable_mcp = false'))
assert.equal(process.env.MISTRAL_API_KEY,undefined)
assert.equal(process.env.VIBE_ACTIVE_MODEL,undefined)
assert.equal(process.argv.length,2)
const output = m=>console.log(JSON.stringify({jsonrpc:'2.0',...m}))
const sid = 'session-oscar'
const notify = (kind,text,sessionId=sid)=>output({method:'session/update',params:{sessionId,update:{sessionUpdate:kind,content:{type:'text',text}}}})
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
  const {id,method,params} = JSON.parse(line)
  if (method==='initialize') {
    assert.equal(params.protocolVersion,1)
    assert.deepEqual(params.clientCapabilities,{})
    return output({id,result:{protocolVersion:1}})
  }
  if (method==='session/new') {
    assert.deepEqual(params.mcpServers,[])
    assert.equal(fs.realpathSync(params.cwd),process.cwd())
    if (process.env.LANG==='auth-test') return output({id,error:{code:-32000,message:'secret example',data:null}})
    return output({id,result:{sessionId:sid}})
  }
  assert.equal(method,'session/prompt')
  assert.equal(params.sessionId,sid)
  const prompt = params.prompt[0].text
  if (prompt.endsWith('error')) return output({id,error:{code:-32603,message:'secret example'}})
  if (prompt.endsWith('perm')) return output({id:42,method:'session/request_permission',params:{}})
  if (prompt.endsWith('tool')) return notify('tool_call','tool data')
  if (prompt.endsWith('too-long')) return console.log('.'.repeat(3200000))
  if (prompt.endsWith('hang')) return
  notify('agent_thought_chunk','ignored')
  notify('agent_message_chunk','ignored','other')
  notify('agent_message_chunk','Réponse ')
  notify('agent_message_chunk',prompt)
  output({id,result:{stopReason:prompt.endsWith('truncated')?'max_tokens':'end_turn'}})
})
`,{mode:0o700})
  return {binary,cwd,model:'default',prompt,activeProcesses,signal:AbortSignal.timeout(6000),
    env:{PATH:process.env.PATH,MISTRAL_API_KEY:'fake',VIBE_ACTIVE_MODEL:'fake'}}
}

test('Vibe ACP · isoler la requête et conserver seulement la réponse texte',options,async t=>{
  const prompt = '/help\nN’écris que « oui ».'
  const request = await fixture(t,prompt)
  assert.equal(await mistralAnswer(request),'Réponse Oscar IA\n'+prompt)
  assert.equal(request.activeProcesses.size,0)
})
test('Vibe ACP · une session non connectée donne un diagnostic sans données du client',options,async t=>{
  const request = await fixture(t,'never sent')
  request.env.LANG = 'auth-test'
  await assert.rejects(mistralAnswer(request),e=>e.oscarVibeDiagnostic === true &&
    e.message === 'Vibe ACP · connecte ton compte Mistral dans Vibe Code, puis relance le test dans Oscar.')
  assert.equal(request.activeProcesses.size,0)
})
test('Vibe ACP · refuser permissions, outils, erreurs, troncature et dépassement',options,async t=>{
  for (const prompt of ['perm','tool','error','truncated','too-long']) {
    const request = await fixture(t,prompt)
    await assert.rejects(mistralAnswer(request),e=>!e.message.includes('secret') &&
      (['perm','tool'].includes(prompt)?e.message.includes('refusée'):e.message.includes('vérifie')))
    assert.equal(request.activeProcesses.size,0)
  }
})
test('Vibe ACP · une annulation arrête le processus',options,async t=>{
  const request = await fixture(t,'hang')
  const abort = new AbortController()
  const pending = mistralAnswer({...request,signal:abort.signal})
  setTimeout(()=>abort.abort(),60)
  await assert.rejects(pending,{name:'AbortError'})
  assert.equal(request.activeProcesses.size,0)
})
