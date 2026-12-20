import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join, delimiter } from 'node:path'
import { tmpdir } from 'node:os'
import { providers, ask } from '../providers.mjs'

// Aucune facture, aucun appel réseau. Les clés des tests sont fictives.
const input = { prompt: 'Rédige un sommaire.', model: 'test-model', mode: 'api' }
function environment(t, patch) {
  for (const [k,v] of Object.entries(patch)) {
    const old = process.env[k]
    process.env[k] = v
    t.after(() => {
      if (old === undefined) delete process.env[k]
      else process.env[k] = old
    })
  }
}
function stub(t, responder) {
  const calls = []
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    const req = { ...opts, url, body: opts.body && JSON.parse(opts.body) }
    calls.push(req)
    const result = await responder(req)
    return result instanceof Response ? result : Response.json(result)
  })
  return calls
}

test('Inventaire local sans appel distant, sans clé, sans modèle cloud', async t => {
  environment(t, { ANTHROPIC_API_KEY: 'secret-anthropic', LM_API_TOKEN: 'secret-lms',
    OSCAR_LLAMAMODEL: 'gguf', OSCAR_LLAMAPORT: '37601', OSCAR_LLAMATOKEN: 'secret-oscar' })
  const calls = stub(t, ({url}) => url.endsWith('/api/tags')
    ? { models: [{name:'qwen'}, {name:'other', remote_host:'https://remote.host'}, {name:'x:cloud'}, {name:'tag', remote_model:'online'}] }
    : { data: [{id:'my-model'}] })
  const list = await providers()
  assert.equal(list.length, 9)
  assert.doesNotMatch(JSON.stringify(list), /secret-/)
  assert.deepEqual(list.find(p => p.id === 'ollama').modes[0].models, ['qwen'])
  assert.deepEqual(list.find(p => p.id === 'lmstudio').modes[0].models, ['my-model'])
  assert.equal(list.find(p => p.id === 'oscar').modes[0].defaultModel, 'gguf')
  assert.equal(calls.length, 2)
  assert.ok(calls.every(req => req.method === 'GET' && req.url.startsWith('http://127.0.0.1:')))
})

test('Six API distantes, extraction de la réponse finale uniquement', async t => {
  environment(t, { OPENAI_API_KEY:'o', ANTHROPIC_API_KEY:'a', MISTRAL_API_KEY:'m',
    MODEL_API_KEY:'f', GEMINI_API_KEY:'g', DEEPSEEK_API_KEY:'d' })
  const calls = stub(t, ({url}) => {
    if (url.endsWith('responses')) return {output:[
      {type:'reasoning', content:[{type:'output_text',text:'ignorer'}]},
      {type:'message', content:[{type:'output_text',text:'OK'}]}
    ]}
    if (url.endsWith('messages')) return {content:[{type:'thinking',text:'ignorer'},{type:'text',text:'OK'}]}
    if (url.endsWith('interactions')) return {steps:[
      {type:'thought',content:[{type:'text',text:'ignorer'}]},
      {type:'model_output',content:[{type:'text',text:'OK'}]}
    ]}
    return {choices:[{message:{content:'OK',reasoning_content:'ignorer'}}]}
  })
  for (const id of ['openai','claude','gemini','muse','mistral','deepseek']) {
    assert.equal(await ask({id,...input,json:true}), 'OK')
  }
  assert.equal(calls.length, 6)
  for (const i of [0,3]) {
    assert.equal(calls[i].body.store,false)
    assert.equal(calls[i].body.text.format.type,'json_object')
  }
  for (const i of [4,5]) assert.equal(calls[i].body.response_format.type,'json_object')
  assert.deepEqual(calls.map(c => c.headers.Authorization || c.headers['x-api-key'] || c.headers['x-goog-api-key']),
    ['Bearer o','a','g','Bearer f','Bearer m','Bearer d'])
  for (const c of calls) {
    assert.match(c.url, /^https:\/\//)
    assert.equal(c.redirect, 'error')
    assert.equal(c.body.model, input.model)
    assert.equal(c.body.input ?? c.body.messages[0].content, input.prompt)
  }
})

test('Trois serveurs locaux, clés séparées, modèle chargé obligatoire', async t => {
  environment(t, { LM_API_TOKEN:'lms', OSCAR_LLAMAMODEL:'gguf', OSCAR_LLAMAPORT:'37001', OSCAR_LLAMATOKEN:'session' })
  const calls = stub(t, ({url}) => {
    if (url.endsWith('tags')) return {models:[{name:'qwen'}, {name:'qwen-remote', remote_host:'example.com'}]}
    if (url.endsWith('models')) return {data:[{id:'mistral'}]}
    if (url.endsWith('/api/chat')) return {message:{content:'OK'}}
    return {choices:[{message:{content:'OK'}}]}
  })
  const query = (id, model) => ask({...input, id, model, mode:'local', json:true})
  await assert.rejects(query('ollama','qwen-remote'), /indisponible/)
  await assert.rejects(query('oscar','absent'), /indisponible/)
  assert.equal(await query('oscar','gguf'), 'OK')
  assert.equal(await query('lmstudio','mistral'), 'OK')
  assert.equal(await query('ollama','qwen'), 'OK')
  const posted = calls.filter(r => r.method === 'POST')
  assert.equal(posted[0].body.response_format.type,'json_object')
  assert.equal(posted[2].body.format,'json')
  assert.deepEqual(posted.map(r => r.headers.Authorization), ['Bearer session','Bearer lms',undefined])
  assert.deepEqual(posted.map(r => new URL(r.url).port), ['37001','1234','11434'])
})

test('Refus avant envoi si clé, mode, modèle ou signal incorrect', async t => {
  environment(t, { OPENAI_API_KEY: '' })
  const calls = stub(t, () => ({}))
  for (const patch of [{}, {mode:'local'}, {id:'constructor'}, {model:'--help'}, {model:'bad\nname'}, {signal:AbortSignal.abort()}]) {
    await assert.rejects(ask({...input,id:'openai',...patch}))
  }
  assert.equal(calls.length, 0)
})

test('Erreurs sans fuite et réponse tronquée refusée', async t => {
  environment(t, { OPENAI_API_KEY: 'secret' })
  const calls = stub(t, () => calls.length === 1 ? new Response('secret',{status:401}) : {status:'incomplete'})
  await assert.rejects(ask({...input,id:'openai'}), e => e.message.includes('401') && !e.message.includes('secret'))
  await assert.rejects(ask({...input,id:'openai'}), /interrompue/)
})

test('CLI simulées, stdin intact, aucun autre secret ni argument shell', {skip: process.platform === 'win32'}, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'oscar-provider-tests-'))
  t.after(() => rm(dir, {recursive:true,force:true}))
  const cli = `#!/usr/bin/env node
const fs=require("node:fs")
const prompt=fs.readFileSync(0,'utf-8')
const bins={codex: null, claude:'ANTHROPIC_API_KEY', vibe:'MISTRAL_API_KEY', 'gemini-api':'GEMINI_API_KEY'}
const name=require('node:path').basename(process.argv[1])
const keys=Object.keys(process.env).filter(key=>key.endsWith('_API_KEY')||key==='OSCAR_LLAMATOKEN')
const result=JSON.stringify({name,prompt,args:process.argv.slice(2),keys})
console.log(name==='codex'?JSON.stringify({type:'item.completed',item:{type:'agent_message',text:result}}):result)
`
  for (const name of ['codex','claude','vibe','gemini-api']) await writeFile(join(dir,name), cli, {mode:0o700})
  environment(t, { PATH:dir + delimiter + process.env.PATH, OPENAI_API_KEY:'one', ANTHROPIC_API_KEY:'two',
    MISTRAL_API_KEY:'three', GEMINI_API_KEY:'four', OSCAR_LLAMATOKEN:'never', EXAMPLE_API_KEY:'never' })
  for (const [id, key] of Object.entries({openai:'',claude:'ANTHROPIC_API_KEY',mistral:'MISTRAL_API_KEY',gemini:'GEMINI_API_KEY'})) {
    const prompt = '-test; $(echo bad)\n' + 'a'.repeat(75000)
    const data = JSON.parse(await ask({...input, id, prompt, mode:'cli'}))
    assert.deepEqual(data.keys, key ? [key] : [])
    assert.equal(data.prompt, prompt)
    assert.ok(!data.args.includes(prompt))
    assert.ok(data.args.includes(({openai:'read-only',claude:'--restricted',mistral:'--disabled-tools',gemini:'--stdin'})[id]))
  }
})

test('Une ligne invalide ne masque pas un modèle local et un nom vide ne suffit pas', async t => {
  environment(t, {OSCAR_LLAMAMODEL:' '})
  const calls = stub(t, ({url}) => url.endsWith('/api/tags')
    ? {models:[null, {name:'qwen'}, {name:'qwen'}, {name:'remote:cloud'}]}
    : {data:[null, {id:' '}, {id:'bad\nname'}]})
  const list = await providers()
  const local = id => list.find(p => p.id === id).modes[0]
  assert.deepEqual(local('ollama').models, ['qwen'])
  assert.equal(local('lmstudio').ready, false)
  assert.equal(local('oscar').ready, false)
  await assert.rejects(ask({...input,id:'lmstudio',mode:'local'}), /Aucun modèle local/)
  assert.ok(calls.every(c => c.method === 'GET'))
})

test('Un échec de flux, une réponse partielle ou sans texte ne valident pas la connexion', async t => {
  environment(t,{OPENAI_API_KEY:'test', GEMINI_API_KEY:'test'})
  const replies = [
    new Response(new ReadableStream({start(c) {c.error(Error('diagnostic-interne'))}})),
    {status:'failed',output:[{type:'message',content:[{type:'output_text',text:'incomplet'}]}]},
    {output:[null,{type:'message',content:[null,{type:'output_text',text:'   '}]}]},
    {steps:{}},
    {models:[{name:'test-model'}]}, {message:{content:'incomplet'},done:false},
    {models:[{name:'test-model'}]}, {message:{content:' '},done:true}
  ]
  stub(t, () => replies.shift())
  const openai = () => ask({...input,id:'openai'})
  const ollama = () => ask({...input,id:'ollama',mode:'local'})
  await assert.rejects(openai(), {message:'OpenAI · réponse du service invalide.'})
  await assert.rejects(openai(), /réponse du service invalide/)
  await assert.rejects(openai(), /aucune réponse textuelle/)
  await assert.rejects(ask({...input,id:'gemini'}), /aucune réponse textuelle/)
  await assert.rejects(ollama(), /réponse du service invalide/)
  await assert.rejects(ollama(), /aucune réponse textuelle/)
  assert.equal(replies.length,0)
})

test('Le délai de requête et l’annulation par l’utilisateur restent distincts', async t => {
  environment(t,{OPENAI_API_KEY:'test'})
  const timer = new AbortController()
  const cancel = new AbortController()
  t.mock.method(AbortSignal, 'timeout', () => timer.signal)
  const calls = stub(t, () => {
    if (calls.length === 1) cancel.abort()
    else timer.abort()
    throw Error('diagnostic-interne')
  })
  await assert.rejects(ask({...input,id:'openai',signal:cancel.signal}), {name:'AbortError'})
  await assert.rejects(ask({...input,id:'openai'}), /délai de quatre minutes dépassé/)
})

test('Un client simulé muet ou en échec après un texte partiel ne valide pas le compte', {skip: process.platform === 'win32'}, async t => {
  const dir = await mkdtemp(join(tmpdir(), 'oscar-provider-tests-'))
  t.after(() => rm(dir, {recursive:true,force:true}))
  await writeFile(join(dir,'codex'), `#!/usr/bin/env node
console.log(JSON.stringify({type:'item.completed',item:{type:'agent_message',text:'partiel'}}))
console.log(JSON.stringify({type:'turn.failed',error:{message:'diagnostic-interne'}}))
`, {mode:0o700})
  await writeFile(join(dir,'claude'), '#!/usr/bin/env node\nconsole.log(" ")\n', {mode:0o700})
  environment(t, {PATH:dir + delimiter + process.env.PATH})
  await assert.rejects(ask({...input,id:'openai',mode:'cli'}), error =>
    /connexion non vérifiée/.test(error.message) && !error.message.includes('diagnostic-interne'))
  await assert.rejects(ask({...input,id:'claude',mode:'account'}), /aucune réponse textuelle/)
})
