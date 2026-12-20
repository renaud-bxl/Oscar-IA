import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,writeFile,rm,readFile} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {authorizeClient} from '../accounts.mjs'
import {deepseekAnswer} from '../deepseek.mjs'
import {providers,ask} from '../providers.mjs'

const options={skip:process.platform==='win32'}
async function fixture(t,code,name='client'){
  const cwd=await mkdtemp(join(tmpdir(),'oscar-client-'))
  t.after(()=>rm(cwd,{force:true,recursive:true}))
  const binary=join(cwd,name)
  await writeFile(binary,'#!/usr/bin/env node\n'+code,{mode:0o700})
  return {cwd,binary,env:{PATH:process.env.PATH},activeProcesses:new Set(),signal:AbortSignal.timeout(6000)}
}
test('No provider offers manual transfer, and five support account mode',async t=>{
  t.mock.method(globalThis,'fetch',async()=>Response.json({models:[],data:[]}))
  const list=await providers()
  assert.equal(list.filter(a=>a.modes.some(m=>m.account)).length,5)
  assert.ok(!list.some(a=>a.modes.some(m=>m.id==='relay')))
  for(const a of list)for(const m of a.modes.filter(m=>m.account)){
    assert.equal(m.ready,m.installed)
    assert.equal(m.defaultModel,'default')
  }
})
test('Authorization uses only the official client sign-in commands',options,async t=>{
  const f=await fixture(t,`
const args=process.argv.slice(2).join(' ')
if(['login','auth login'].includes(args))process.exit(0)
if(!['acp',''].includes(args))process.exit(1)
const method=args==='acp'?'oauth-personal':'browser-auth'
if(method==='browser-auth'&&(require('node:fs').realpathSync(process.env.VIBE_HOME)!==process.cwd()||process.env.VIBE_TOKEN_STORE!=='keyring'))process.exit(1)
require('node:readline').createInterface({input:process.stdin}).on('line',line=>{
 const p=JSON.parse(line)
 if(p.id===1&&p.method==='initialize')console.log(JSON.stringify({id:1,jsonrpc:'2.0',result:{protocolVersion:1,authMethods:[{id:method}]}}))
 else if(p.id===2&&p.method==='authenticate'&&p.params.methodId===method) console.log(JSON.stringify({id:2,jsonrpc:'2.0',result:{}}))
 else process.exit(1)
})`)
  for(const id of ['gemini','claude','openai','mistral'])assert.equal(await authorizeClient({...f,id}),true)
  await assert.rejects(authorizeClient({...f,id:'unknown'}))
  assert.equal(f.activeProcesses.size,0)
})
test('Authorization rejects an unexpected sign-in flow without exposing its output',options,async t=>{
  const f=await fixture(t,`console.log(JSON.stringify({id:1,jsonrpc:'2.0',result:{protocolVersion:1,authMethods:[{id:'secret-test'}]}}))`)
  await assert.rejects(authorizeClient({...f,id:'gemini'}),e=>!e.message.includes('secret-test'))
})
test('DeepSeek reads the prompt from stdin only with a restricted account profile',options,async t=>{
  const f=await fixture(t,`
const args=process.argv.slice(2)
if(args.includes('--dump-config')){console.log(require('node:fs').readFileSync(args[3],'utf8'));process.exit(0)}
if(args.slice(-5).join(' ')!=='--permission-mode read-only --approval-policy never -')process.exit(1)
console.error('sensitive trace')
console.log(require('node:fs').readFileSync(0,'utf8'))
`)
  assert.equal(await deepseekAnswer({...f,model:'default',prompt:'Oscar test'}),'Oscar test')
  const profile=await readFile(join(f.cwd,'oscar.yml'),'utf8')
  assert.match(profile,/provider: deepseek-account/)
  assert.match(profile,/tool-fs\n  disabled: true/)
  assert.equal(f.activeProcesses.size,0)
})
test('DeepSeek fails closed when an unknown tool is active',options,async t=>{
  const f=await fixture(t,`
const args=process.argv.slice(2)
console.log(require('node:fs').readFileSync(args[3],'utf8')+'- id: tool-external\\n  disabled: false\\n')
`)
  await assert.rejects(deepseekAnswer({...f,model:'default',prompt:'No send'}),/DeepSeek/)
})
test('Claude account never receives the API key configured in Oscar',options,async t=>{
  const f=await fixture(t,`if(process.env.ANTHROPIC_API_KEY||process.argv.includes('--bare')||!process.argv.includes('--restricted'))process.exit(1)
console.log(require('node:fs').readFileSync(0,'utf8'))`,'claude')
  const old=process.env
  process.env={...old,PATH:f.cwd+':'+old.PATH,ANTHROPIC_API_KEY:'fake'}
  try{assert.equal(await ask({id:'claude',mode:'account',model:'default',prompt:'Test'}),'Test')}
  finally{process.env=old}
})
