import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, writeFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join, dirname} from 'node:path'
import {geminiAnswer} from '../gemini.mjs'

// A local NDJSON fixture. No real account, profile or provider request.
async function fixture(t) {
  const cwd = await mkdtemp(join(tmpdir(), 'oscar-agy-test-'))
  t.after(() => rm(cwd,{recursive:true,force:true}))
  const binary = join(cwd,'agy')
  await writeFile(binary,`#!/usr/bin/env node
const args=process.argv.slice(2)
const settings=JSON.parse(args[args.indexOf('--settings')+1])
let text=''
process.stdin.setEncoding('utf8').on('data',c=>{text+=c}).on('end',()=>{
  const request=JSON.parse(text)
  const send=event=>console.log(JSON.stringify(event))
  const model=args[args.indexOf('--model')+1]
  send({event:'init'})
  send({event:'step_update',step_update:{step_type:'thinking',text:'not-a-response'}})
  if(model==='failure'){console.error('private-cli-data');process.exit(1)}
  if(model==='bind'){console.error('Failed to start: listen tcp 127.0.0.1:0: bind: operation not permitted private-cli-data');process.exit(1)}
  if(model==='login'){console.error('authentication required private-cli-data');process.exit(1)}
  if(model==='over'){return send({event:'result',result:{status:'ERROR',error:'quota exceeded private-cli-data'}})}
  if(model==='malformed')return console.log('invalid-output')
  if(model==='missing')return
  if(model==='tool')send({event:'step_update',step_update:{step_type:'tool'}})
  if(model==='wait')return setTimeout(()=>process.exit(1),10000)
  const answer={event:'result',result:{status:model==='denied'?'ERROR':'SUCCESS',
    response:JSON.stringify({request,args,settings,keys:[process.env.GEMINI_API_KEY,process.env.GOOGLE_API_KEY,process.env.ANTHROPIC_API_KEY]})}}
  send(answer)
  if(model==='duplicate')send(answer)
})
`, {mode:0o700})
  return {binary,cwd,model:'default',prompt:'/test "private"\n{"event":"user"}',signal:AbortSignal.timeout(6000),
    env:{HOME:cwd,PATH:dirname(process.execPath),GEMINI_API_KEY:'fake',GOOGLE_API_KEY:'fake',ANTHROPIC_API_KEY:'fake'},
    activeProcesses:new Set()}
}

const posix = {skip: process.platform === 'win32'}
test('Antigravity · une tâche sur stdin, sans clé ni permission, seule la réponse finale est conservée',posix,async t=>{
  const input = await fixture(t)
  const {request,args,settings,keys} = JSON.parse(await geminiAnswer(input))
  assert.deepEqual(request,{event:'user',message:{content:input.prompt}})
  assert.deepEqual(keys,[null,null,null])
  assert.equal(args.includes('--model'),false)
  assert.equal(args.join(' ').includes('private'),false)
  assert.ok(args.includes('--disable-slash-commands'))
  assert.ok(args.includes('--sandbox'))
  assert.ok(!args.includes('--dangerously-skip-permissions'))
  assert.equal(args[args.indexOf('--input-format')+1],'stream-json')
  assert.equal(args[args.indexOf('--output-format')+1],'stream-json')
  assert.equal(settings.toolPermission,'strict')
  assert.equal(settings.agentMode,'')
  assert.equal(settings.modelProvider,'')
  assert.equal(settings.useG1Credits,false)
  assert.deepEqual(settings.permissions.allow,[])
  for(const name of ['command','unsandboxed','mcp','read_file','write_file','read_url','execute_url']){
    assert.ok(settings.permissions.deny.includes(name+'(*)'))
  }
  const pinned=JSON.parse(await geminiAnswer({...input,model:'gemini-test'}))
  assert.deepEqual(pinned.args.slice(-2),['--model','gemini-test'])
  assert.equal(input.activeProcesses.size,0)
})
test('Antigravity · échec fermé pour les outils, erreurs et résultats ambigus',posix,async t=>{
  const input=await fixture(t)
  for(const model of ['failure','malformed','missing','denied','duplicate','tool']){
    await assert.rejects(geminiAnswer({...input,model}),err=>
      err.message.startsWith('Gemini ·') && !err.message.includes('private'))
    assert.equal(input.activeProcesses.size,0)
  }
  await assert.rejects(geminiAnswer({...input,model:'--flag'}),/Modèle invalide/)
})
test('Antigravity · l’arrêt interrompt le processus et libère la référence',posix,async t=>{
  const input=await fixture(t)
  const stop = new AbortController()
  const run=geminiAnswer({...input,model:'wait',signal:stop.signal})
  assert.equal(input.activeProcesses.size,1)
  stop.abort()
  await assert.rejects(run,{name:'AbortError'})
  assert.equal(input.activeProcesses.size,0)
})
test('Antigravity · distingue une panne locale, une déconnexion, une limite et une réponse manquante',posix,async t=>{
  const input=await fixture(t)
  for(const [model,reason] of [['bind','port local'],['login','compte Google'],['over','limite de requêtes'],['missing','réponse finale']]){
    await assert.rejects(geminiAnswer({...input,model}),err=>
      err.oscarGeminiDiagnostic === true && err.message.includes(reason) && !err.message.includes('private'))
    assert.equal(input.activeProcesses.size,0)
  }
})
