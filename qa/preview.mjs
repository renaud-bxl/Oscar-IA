// node qa/preview.mjs /path/to/Oscar-IA-Apercu-v2b10.app
import {spawn} from 'node:child_process'
import {createInterface} from 'node:readline'
import {randomUUID,randomBytes} from 'node:crypto'
import {existsSync,mkdtempSync,readFileSync,rmSync,readdirSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {resolve,join} from 'node:path'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {createContext,runInContext} from 'node:vm'
import {setTimeout as delay} from 'node:timers/promises'

const resources=resolve(process.argv[2],'Contents/Resources')
// Keep the real bundle mode while running all tests under a disposable HOME.
const plist=readFileSync(join(resources,'../Info.plist'),'utf8')
const field=key=>new RegExp('<key>'+key+'</key>\\s*<string>([^<]*)</string>').exec(plist)?.[1]
const identifier=field('CFBundleIdentifier')
assert.ok(['be.oscaria.desktop.preview.v2b10','be.oscaria.desktop'].includes(identifier),'Unknown bundle identifier')
const preview=identifier==='be.oscaria.desktop.preview.v2b10'
assert.equal(field('CFBundleVersion'),'10')
assert.equal(field('CFBundleShortVersionString'),'2.0.0')
assert.equal(field('OscarReleaseVersion'),'2.0.0-beta.10')
if(process.argv[3])assert.equal(process.argv[3],preview?'preview':'release')
const home=mkdtempSync(join(tmpdir(),'oscar-isolated-'))
const log=join(home,'journal.log')
writeFileSync(log,'')
const scenario=name=>writeFileSync(join(home,'sb-fixture'),name)
scenario('both')
const history=()=>readFileSync(log,'utf8').trim().split('\n').filter(Boolean)
const embedded=join(resources,'runtime','node')
const localOnly=/<key>OscarLocalOnly<\/key>\s*<true\s*\/>/.test(plist)
const light=localOnly||existsSync(join(resources,'runtime-setup.sh'))
assert.ok(preview||!light,'Public package requires the private runtime')
if(localOnly)assert.ok(!existsSync(join(resources,'runtime-setup.sh')))
assert.equal(existsSync(embedded),!light,'Ambiguous or missing runtime')
console.log(light?'Light preview — using the local development runtime for the engine test':'Embedded runtime — test without system Node')
const env={PATH:'/usr/bin:/bin',HOME:home,TMPDIR:home,OSCAR_MAC_DESKTOP:'1',OSCAR_PREVIEW:preview?'1':'0',OSCAR_FIXTURES:'isolated'}
if(preview)env.OSCAR_HOME=join(home,'.oscar-ia-preview-v2b10')
const child=spawn(light?process.execPath:embedded,['--import',fileURLToPath(new URL('./offline.mjs',import.meta.url)),join(resources,'bridge.mjs')],
  {cwd:resources,stdio:['pipe','pipe','pipe'],env})
const replies=new Map()
const checkRedaction=line=>assert.ok(!/os_[a-f0-9]{48}|SB_PRIVATE_TEST_DETAIL/i.test(line),'Sensitive data in bridge output')
createInterface({input:child.stderr}).on('line',line=>{
  checkRedaction(line)
  console.warn('Packaged bridge diagnostic withheld')
})
createInterface({input:child.stdout}).on('line',line=>{
  checkRedaction(line)
  const {id,value,error}=JSON.parse(line)
  const reply=replies.get(id)
  replies.delete(id)
  reply(error,value)
})
const call=(action,payload={})=>new Promise((yes,no)=>{
  const id=randomUUID()
  const expiry=setTimeout(()=>no(Error('Timeout '+action)),12000)
  replies.set(id,(error,value)=>{clearTimeout(expiry);error?no(Error(action+' refused')):yes(value)})
  child.stdin.write(JSON.stringify({id,action,payload})+'\n')
})
try{
  const init=await call('init')
  assert.equal(init.base,join(home,preview?'Oscar IA Aperçu V2 bêta 10':'Oscar IA'))
  assert.deepEqual(init.settings,preview?{done:true,lang:'fr'}:{})
  // Production presents onboarding. Complete it only in the fixture profile.
  if(!preview)await call('settings',{folder:init.base,lang:'fr'})
  assert.deepEqual(init.projects,[])
  const cli=await call('cliCheck',{localOnly:true})
  const details=['gencode','muse','embedded'].map(i=>[i,cli[i].found,cli[i].signature,!!cli[i].canLogin])
  console.log('Read-only local check [client, found, signature, eligible]',details)
  if(cli.trustCheckFailed){
    assert.ok(!cli.muse.canLogin && !cli.gencode.canLogin)
    console.log('System reference check failed. All launches blocked.')
  }
  const load=f=>readFileSync(join(resources,'public',f),'utf8')
  const node=()=>({addEventListener(){},showModal(){this.open=true},contains(){return false},innerHTML:''})
  const els={'#side':node(),'#top':node(),'#modal':node(),'#view':node(),'#toast':node()}
  const document={querySelector:s=>els[s]||null,querySelectorAll:()=>[],addEventListener(){},documentElement:{},body:node()}
  const window={addEventListener(){},oscarNative:async(action,payload)=>{
    if(action==='keyStatus')return {enabled:false,ids:[]}
    if(action==='hardware')return {models:[],cpu:'Fictitious',ram:16}
    assert.ok(['init','providers','sbExample','sbStatus','cliCheck','manusApi','oauthStatus'].includes(action))
    return call(action,payload)
  }}
  const c=createContext({navigator:{language:'fr'},document,window,location:{hash:''},MutationObserver:class {observe(){}},structuredClone,clearTimeout,setTimeout,console})
  const run=code=>runInContext(code,c)
  for(const [,name] of load('index.html').matchAll(/<script defer src="([^"]+)"/g))runInContext(load(name),c,{filename:name})
  for(let n=0;n<100&&!els['#side'].innerHTML;n++)await delay(30)
  const sidebar=els['#side'].innerHTML
  assert.match(sidebar,/<small>Intelligence<[/]small>/)
  assert.ok(sidebar.indexOf('<small>Intelligence')<sidebar.indexOf('data-val="store"'))
  assert.match(sidebar,/data-val="store"[^>]*>[^]*?Catalogue IA<[/]button><button [^>]+data-do="sbLandingKey"[^>]+>[^]*?Second Brain<[/]button>/)
  assert.equal(sidebar.split('data-do="sbLandingKey"').length,2)
  assert.ok(run("!!icons.secondBrain && icons.brain !== icons.secondBrain"))
  assert.ok(sidebar.includes(run("icon('secondBrain')")+'Second Brain</button>'))
  assert.ok(load('second-brain.css').includes('.sbArtwork'))
  assert.ok(readFileSync(join(resources,'bridge.mjs'),'utf8').includes("'second-brain':'https://second-brain.yconlab.net'"))
  assert.ok(readFileSync(join(resources,'second-brain-personal.mjs'),'utf8').includes('https://second-brain.yconlab.net/api/public-routes/oscar'))
  const modal=()=>els['#modal'].innerHTML
  await run("act('sbLandingKey')")
  assert.match(modal(),/id="sbCredential" type="password"/)
  assert.match(modal(),/Oscar IA est gratuit. Second Brain est un service payant et facultatif/)
  assert.match(modal(),/Exemple fictif/)
  assert.match(modal(),/data-do="sbSite"[^>]+title="https:\/\/second-brain\.yconlab\.net"/)
  assert.equal(modal().match(/type="checkbox" autocomplete="off" name="sbAccess"/g).length,2)
  assert.doesNotMatch(modal(),/type="radio"|Choisir un seul accès/)
  assert.match(modal(),/data-do="sbCheckKey"[^>]*disabled/)
  assert.match(modal(),/data-do="sbDiagnostic"/)
  await run("act('sbDiagnostic')")
  assert.match(modal(),/sbProbeKey/)
  assert.match(modal(),/data-do="sbRunProbe"[^>]*disabled/)
  await run("act('sbKey')")
  assert.doesNotMatch(modal(),/checked|os_[a-f0-9]{48}/i)
  console.log('Extracted assets · dedicated icon under Catalogue IA, offer, URL, masked input, rights and disabled confirmation OK')
  await run("act('oauthOpen')")
  assert.match(modal(),/MCP et OAuth désactivés/)
  assert.doesNotMatch(modal(),/oauthDiscover|oauthAuthorize|sbCredential/)
  await run("act('cliOpen')")
  assert.match(modal(),/Approbations Muse Code/)
  assert.match(modal(),/GenCode CLI/)
  assert.match(modal(),/data-do="manusApi"/)
  await run("act('manusApi')")
  assert.match(modal(),/id="manusKey"/)
  assert.deepEqual(history(),[])
  console.log('Bundled screens in simulated DOM including diagnosis: passed. No login, no requests on display.')
  const p=await call('create',{folder:init.base,name:'Synthetic',brief:'SYNTHETIC_42'})
  const id=p.id
  await call('note',{id,title:'Private',body:'LOCAL_ONLY',shared:false})
  const initial=await call('get',{id})
  const connection=mode=>call('sbConnect',{id:'sb-example',mode,confirmed:true,credential:'os_'+randomBytes(24).toString('hex')})
  const dual=await connection('both')
  assert.equal(dual.read,true)
  assert.equal(dual.write,true)
  const status=await call('oauthStatus')
  assert.equal(status.enabled,false)
  assert.equal(status.active,null)
  await assert.rejects(call('oauthDiscover',{confirmed:true}))
  await assert.rejects(call('oauthAuthorize',{confirmed:true,ref:randomUUID()}))
  assert.equal((await call('sbStatus',{id})).mode,'both')
  assert.deepEqual(history(),['connect'])
  console.log('MCP/OAuth disabled. No discovery, no authorization, HTTP test session unchanged.')
  const draft=await call('sbPrepareBatch',{id,selection:['project']})
  assert.deepEqual(history(),['connect'])
  const approval={id,ref:draft.ref,indices:[0],confirmed:true,privateConfirmed:false}
  const receipt=await call('sbCommitBatch',approval)
  assert.equal(receipt.sent,1)
  await assert.rejects(call('sbCommitBatch',approval))
  assert.deepEqual(history(),['connect','connect','remember'])
  const dualQuery=await call('sbPrepareSearch',{id,query:'Fictif'})
  assert.deepEqual(history(),['connect','connect','remember'])
  assert.equal((await call('sbSearch',{id,ref:dualQuery.ref,confirmed:true}))[0].body,'Fictif A')
  assert.deepEqual(history(),['connect','connect','remember','connect','search'])
  await call('sbDisconnect',{id})
  assert.equal((await connection('read')).read,true)
  await assert.rejects(call('sbPrepareBatch',{id,selection:['project']}))
  const search=await call('sbPrepareSearch',{id,query:'Fictif'})
  assert.equal((await call('sbSearch',{id,ref:search.ref,confirmed:true}))[0].body,'Fictif A')
  await call('sbDisconnect',{id})
  assert.deepEqual(await call('get',{id}),initial)
  assert.equal(history().filter(x=>x==='remember').length,1)
  console.log('Second Brain mock: dual-mode write + search, private note excluded, replay blocked, read-only search, project unchanged.')
  const probe=(extra={})=>call('sbCheckReadOnly',{confirmed:true,credential:'os_'+randomBytes(24).toString('hex'),...extra})
  const beforeProbe=history()
  await assert.rejects(probe({id}))
  assert.deepEqual(history(),beforeProbe)
  // Exercise the packaged bridge, including the example used by the sidebar.
  // Exactly one connect per confirmation, without discovery, lookup or write.
  for(const [name,failure] of [
    ['401','unauthorized'],['403','forbidden'],['bad-json','protocol'],
    ['bad-rights','protocol'],['unavailable','unavailable'],['restricted'],['read'],['write'],['both']
  ]){
    scenario(name)
    const read=name==='read'||name==='both',write=name==='write'||name==='both'
    const before=history(),start=Date.now()
    const report=await connection('both')
    if(failure)assert.deepEqual(report,{sbFailure:failure})
    else{
      assert.equal(report.personal,true)
      assert.equal(report.httpStatus,200)
      assert.ok(Number.isSafeInteger(report.checkedAt)&&report.checkedAt>=start&&report.checkedAt<=Date.now())
      assert.deepEqual(report.rights,{read,write})
      assert.equal(report.read,read)
      assert.equal(report.write,write)
      assert.equal(report.mode,name)
    }
    const active=await call('sbStatus',{id})
    assert.equal(active.mode,read||write?name:'off')
    if(read||write)await call('sbDisconnect',{id})
    assert.deepEqual(history(),[...before,'connect'])
    const check=await probe()
    assert.deepEqual(check,failure?{sbFailure:failure}:{accepted:read&&!write,read,write})
    assert.equal((await call('sbStatus',{id})).mode,'off')
    assert.deepEqual(history(),[...before,'connect','connect'])
    const {checkedAt,...diagnostic}=await call('sbDiagnose',{confirmed:true,credential:'os_'+randomBytes(24).toString('hex')})
    assert.ok(Number.isSafeInteger(checkedAt)&&checkedAt>=start&&checkedAt<=Date.now())
    const httpStatus=name==='unavailable'?null:name==='401'||name==='403'?Number(name):200
    assert.deepEqual(diagnostic,failure?{httpStatus,issue:failure}:{httpStatus,wire:{can_read:read,can_write:write},decoded:{read,write}})
    assert.equal((await call('sbStatus',{id})).mode,'off')
    assert.deepEqual(history(),[...before,'connect','connect','connect'])
  }
  assert.deepEqual(await call('get',{id}),initial)
  console.log('Packaged bridge mocks: 9 cases × connection, read-only probe and diagnosis. One connect per check. No probe session or project change.')
  const manus=(op,params={})=>call('manusApi',{op,...params})
  assert.equal((await manus('verify',{key:randomUUID()})).connected,true)
  const task=await manus('preview',{prompt:'Proposer une affiche fictive.'})
  assert.ok(task.ref)
  assert.equal((await manus('send',{ref:task.ref,content:true,cost:true})).tracking,true)
  assert.ok(JSON.stringify(await manus('read')).includes('FICTIVE'))
  await manus('disconnect')
  for(const agent of [{id:'muse',mode:'api',model:'muse-spark-1.3'},{id:'genspark',mode:'api',model:'fictif/alpha'}]){
    await call('key',{id:agent.id,key:randomUUID()})
    assert.equal(await call('probe',{agent}),'OK')
    await call('key',{id:agent.id,key:''})
  }
  assert.deepEqual(history().slice(-5),['user.me','task.create','task.listMessages','meta','router'])
  assert.ok(!history().includes('blocked'))
  const dirs=readdirSync(home)
  assert.ok(!dirs.includes('.oscar-ia-preview-5'))
  assert.equal(dirs.includes('.oscar-ia-preview-v2b10'),preview)
  assert.equal(dirs.includes('.oscar-ia'),!preview)
  console.log('Manus, Muse and Genspark Router mocks: passed. Network disabled.')
}finally{
  child.stdin.end()
  if(child.exitCode===null)await new Promise(r=>{const t=setTimeout(()=>child.kill('SIGKILL'),3000);child.once('exit',()=>{clearTimeout(t);r()})})
  rmSync(home,{recursive:true,force:true})
}
