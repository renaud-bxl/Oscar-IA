import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {setTimeout as delay} from 'node:timers/promises'

const source=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
const scripts=[...source('index.html').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1])
const hardware={models:[],cpu:'Example',ram:16}
function inventory(){
  return [
    ['openai','OpenAI','ChatGPT','Codex','OPENAI_API_KEY'],
    ['claude','Claude','Claude','Claude Code','ANTHROPIC_API_KEY','Claude Code'],
    ['gemini','Gemini','Gemini','Antigravity','GEMINI_API_KEY','Gemini API CLI'],
    ['mistral','Mistral','Vibe','Vibe ACP','MISTRAL_API_KEY','Vibe Code'],
    ['deepseek','DeepSeek','DeepSeek','DeepSeek Harness','DEEPSEEK_API_KEY']
  ].map(([id,name,desktopName,client,keyEnv,cli])=>{
    const installed=id!=='mistral'
    const modes=[
      {id:id==='openai'?'cli':'account',name:client,account:true,installed,ready:installed,
        models:['default'],defaultModel:'default',detail:client},
      {id:'api',name:'API',ready:false,models:['example'],defaultModel:'example',detail:'Ajoute '+keyEnv+'.'}
    ]
    if(cli)modes.push({id:'cli',name:cli,installed:id==='claude',ready:false,models:['example'],defaultModel:'example',detail:cli})
    return {id,name,keyEnv,desktop:true,desktopName,modes}
  })
}
function launch(lang,hardware,providers=inventory()){
  const node=()=>({addEventListener(){},showModal(){this.open=true},contains(){return false},innerHTML:''})
  const els={'#side':node(),'#top':node(),'#modal':node(),'#view':node()}
  const document={querySelector:s=>els[s]||null,querySelectorAll:()=>[],addEventListener(){},documentElement:{},body:node()}
  const calls=[],probes=[],fail=new Set(),saves=[]
  const window={addEventListener(){},oscarNative:async (action,payload)=>{
    calls.push(action)
    if(action==='init')return {projects:[],settings:{lang,defaults:saves.at(-1)?.defaults||[]},base:'/tmp'}
    if(action==='providers')return providers
    if(action==='keyStatus')return {enabled:true,ids:[]}
    if(action==='hardware')return hardware
    if(action==='settings'){saves.push(structuredClone(payload));return true}
    if(action==='authorizeAgent'){fail.delete(payload.id);return true}
    if(action==='probe'){
      probes.push(structuredClone(payload))
      if(fail.has(payload.agent.id))throw Error('Sign-in needed')
      return 'OK'
    }
    throw Error('Unexpected request '+action)
  }}
  const c=createContext({navigator:{language:lang},document,location:{hash:''},window,
    MutationObserver:class {observe(){}},structuredClone,clearTimeout,setTimeout,console})
  const run=code=>runInContext(code,c)
  for(const name of scripts)runInContext(source(name),c,{filename:name})
  return {run,els,calls,probes,fail,saves}
}
test('L’assistant démarre même avec une détection matérielle bloquée',async()=>{
  const {els,run,calls}=launch('fr',new Promise(()=>{}))
  await delay(350)
  assert.match(els['#view'].innerHTML,/Que veux-tu créer/)
  const modal=els['#modal']
  assert.ok(modal.open)
  assert.match(modal.innerHTML,/Découvrir sans clé/)
  run("wizard('claude')")
  assert.equal(run('setup.mode'),'account')
  assert.doesNotMatch(modal.innerHTML,/wizardKey|remember/)
  await run("setupAct('mode','api')")
  assert.match(modal.innerHTML,/Obtenir une clé/)
  assert.match(modal.innerHTML,/id="remember">/)
  await run("setupAct('mode','account')")
  assert.doesNotMatch(modal.innerHTML,/wizardKey/)
  await run("setupAct('add')")
  assert.deepEqual(structuredClone(run('setup.team')),[{id:'claude',mode:'account',model:'default'}])
  assert.deepEqual(calls.sort(),['hardware','init','keyStatus','providers'])
})
test('Connexion guidée par projet, textes échappés et choix du contrôleur',async()=>{
  const {els,run}=launch('en',hardware)
  await delay(10)
  const modal=els['#modal']
  assert.match(modal.innerHTML,/Welcome to Oscar IA/)
  run("p={id:'p',name:'<test>',team:[],brief:'Work'};wizard(null,p)")
  assert.match(modal.innerHTML,/Project team/)
  assert.match(modal.innerHTML,/&lt;test&gt;/)
  await run("setupAct('choose','claude')")
  assert.doesNotMatch(modal.innerHTML,/wizardKey/)
  await run("setupAct('mode','api')")
  assert.match(modal.innerHTML,/Get a key/)
  await run("setupAct('mode','account')")
  await run("setupAct('add')")
  assert.match(modal.innerHTML,/Claude Code/)
  assert.equal(run('p.team.length'),0)
  run("p.sessions=[{team:[{id:'a',name:'A'},{id:'b',name:'B'}]}];p.request={kind:'plan',id:'r',tasks:[{id:'t1',title:'<Text>',author:'a',reviewer:'b'}]};reviewPlan()")
  assert.match(modal.innerHTML,/&lt;Text&gt;/)
  assert.match(modal.innerHTML,/Start work/)
  assert.match(modal.innerHTML,/class="reviewer"/)
})

for(const [lang,action,detected,missing,failed] of [
  ['fr','Tester et ajouter','application détectée','à installer','Compte à vérifier'],
  ['en','Test and add','app detected','install required','Check sign-in'],
  ['nl','Testen en toevoegen','app gevonden','installeren','Aanmelding nakijken']
]){
  test('Comptes intégrés, vérification à la demande et sélection sur réussite · '+lang,async()=>{
    const apps=inventory()
    const {els,run,calls,probes,fail}=launch(lang,hardware,apps)
    await delay(10)
    const modal=els['#modal']
    const team=()=>structuredClone(run('setup.team'))
    for(const app of apps){
      run("wizard('"+app.id+"')")
      assert.equal(run('setup.mode'),app.id==='openai'?'cli':'account')
      assert.ok(modal.innerHTML.includes(app.desktopName+' · '+detected),app.desktopName)
      assert.doesNotMatch(modal.innerHTML,/wizardKey|id="remember"|data-arg="relay"|type="password"/)
      assert.ok(!modal.innerHTML.includes(app.keyEnv))
      if(app.id==='mistral'){
        assert.ok(modal.innerHTML.includes('Vibe ACP · '+missing))
        assert.doesNotMatch(modal.innerHTML,/Vibe Code|data-w="(?:test|add)"/)
      }
    }
    run("p={id:'p',name:'Projet',brief:'Private draft',team:[]};wizard(null,p)")
    assert.ok(modal.innerHTML.includes(action+' (4)'))
    assert.deepEqual(calls.sort(),['hardware','init','keyStatus','providers'])
    assert.deepEqual(team(),[])
    fail.add('claude')
    await run("setupAct('testAccounts')")
    const agents=['openai','claude','gemini','deepseek'].map(id=>({id,mode:id==='openai'?'cli':'account',model:'default'}))
    assert.deepEqual(probes,agents.map(agent=>({agent,lang})))
    assert.deepEqual(team(),agents.filter(agent=>agent.id!=='claude'))
    assert.ok(modal.innerHTML.includes(failed+' · Claude'))
    assert.ok(modal.innerHTML.includes(action+' (1)'))
    fail.clear()
    await run("setupAct('testAccounts')")
    assert.equal(probes.length,5)
    assert.deepEqual(probes[4],{agent:agents[1],lang})
    assert.equal(team().length,4)
    assert.equal(new Set(team().map(agent=>agent.id)).size,4)
    assert.equal(run('p.team.length'),0)
    assert.doesNotMatch(modal.innerHTML,/wizardKey|data-w="testAccounts"/)
    assert.ok(calls.every(call=>['init','providers','hardware','keyStatus','probe'].includes(call)))
  })
}

test('Un clic conserve les choix, vérifie les comptes, relance uniquement la connexion validée',async()=>{
  const {els,run,calls,probes,fail,saves}=launch('fr',hardware)
  await delay(20)
  assert.match(els['#view'].innerHTML,/Connecter mes IA/)
  const ids=run('ai.filter(a=>accountOf(a)?.ready).map(a=>a.id)')
  for(const id of ids){
    els['#check-'+id]={}
    els['#auth-'+id]={hidden:true,addEventListener(key,fn){this.click=fn}}
  }
  els['#quickReport']={isConnected:true}
  els['#modal'].querySelector=()=>({insertAdjacentHTML(){}})
  fail.add('claude')
  run("base.settings.defaults=[{id:'openai',mode:'api',model:'custom'}]")
  await run("quickConnect()")
  assert.equal(probes.length,ids.length)
  assert.equal(saves.length,1)
  assert.equal(saves[0].defaults[0].mode,'api')
  assert.ok(!saves[0].defaults.some(t=>t.id==='claude'))
  assert.equal(els['#auth-claude'].hidden,false)
  assert.ok(!calls.includes('authorizeAgent'))
  await els['#auth-claude'].click()
  assert.equal(calls.filter(a=>a==='authorizeAgent').length,1)
  assert.equal(probes.length,ids.length+1)
  assert.equal(probes.at(-1).agent.id,'claude')
  assert.equal(saves.at(-1).defaults.filter(t=>t.id==='claude').length,1)
  assert.equal(els['#auth-claude'].hidden,true)
  assert.deepEqual(saves.at(-1).defaults.slice(0,-1),saves[0].defaults)
})
