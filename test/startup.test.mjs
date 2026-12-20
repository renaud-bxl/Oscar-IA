import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {setTimeout as delay} from 'node:timers/promises'

const source=file=>readFileSync(new URL('../public/'+file,import.meta.url),'utf8')
const scripts=[...source('index.html').matchAll(/<script defer src="([^"]+)"/g)].map(m=>m[1])
function launch(lang,hardware){
  const node=()=>({addEventListener(){},showModal(){this.open=true},contains(){return false},innerHTML:''})
  const els={'#side':node(),'#top':node(),'#modal':node(),'#view':node()}
  const document={querySelector:s=>els[s]||null,querySelectorAll:()=>[],addEventListener(){},documentElement:{},body:node()}
  const calls=[]
  const provider={id:'claude',name:'Claude',keyEnv:'ANTHROPIC_API_KEY',modes:[
    {id:'api',name:'API',ready:false,models:['example'],defaultModel:'example'},
    {id:'relay',name:'Manual',ready:true,models:['application'],defaultModel:'application'}
  ]}
  const window={addEventListener(){},oscarNative:async action=>{
    calls.push(action)
    if(action==='init')return {projects:[],settings:{lang},base:'/tmp'}
    if(action==='providers')return [provider]
    if(action==='keyStatus')return {enabled:true,ids:[]}
    if(action==='hardware')return hardware
    throw Error('Unexpected request '+action)
  }}
  const c=createContext({navigator:{language:lang},document,location:{hash:''},window,
    MutationObserver:class {observe(){}},structuredClone,clearTimeout,setTimeout,console})
  const run=code=>runInContext(code,c)
  for(const name of scripts)runInContext(source(name),c,{filename:name})
  return {run,els,calls}
}
test('L’assistant démarre même avec une détection matérielle bloquée',async()=>{
  const {els,run,calls}=launch('fr',new Promise(()=>{}))
  await delay(350)
  assert.match(els['#view'].innerHTML,/Que veux-tu créer/)
  const modal=els['#modal']
  assert.ok(modal.open)
  assert.match(modal.innerHTML,/Découvrir sans clé/)
  run("wizard('claude')")
  assert.match(modal.innerHTML,/Obtenir une clé/)
  assert.match(modal.innerHTML,/id="remember">/)
  await run("setupAct('mode','relay')")
  assert.doesNotMatch(modal.innerHTML,/wizardKey/)
  await run("setupAct('add')")
  assert.match(modal.innerHTML,/Copier-coller/)
  assert.deepEqual(calls.sort(),['hardware','init','keyStatus','providers'])
})
test('Connexion guidée par projet, textes échappés et choix du contrôleur',async()=>{
  const {els,run}=launch('en',{models:[],cpu:'Example',ram:16})
  await delay(10)
  const modal=els['#modal']
  assert.match(modal.innerHTML,/Welcome to Oscar IA/)
  run("p={id:'p',name:'<test>',team:[],brief:'Work'};wizard(null,p)")
  assert.match(modal.innerHTML,/Project team/)
  assert.match(modal.innerHTML,/&lt;test&gt;/)
  await run("setupAct('choose','claude')")
  assert.match(modal.innerHTML,/Get a key/)
  await run("setupAct('mode','relay')")
  await run("setupAct('add')")
  assert.match(modal.innerHTML,/Copy and paste/)
  run("p.sessions=[{team:[{id:'a',name:'A'},{id:'b',name:'B'}]}];p.request={kind:'plan',id:'r',tasks:[{id:'t1',title:'<Text>',author:'a',reviewer:'b'}]};reviewPlan()")
  assert.match(modal.innerHTML,/&lt;Text&gt;/)
  assert.match(modal.innerHTML,/Start work/)
  assert.match(modal.innerHTML,/class="reviewer"/)
})
