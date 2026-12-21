import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {cliLogin,loginScript} from '../cli-login.mjs'
import policy from '../desktop/policy.cjs'

// All paths, signatures, processes and OS replies are fictional. No client runs.
function fixture(){
  const f={calls:[],clock:100,platform:'darwin',status:'valid',identity:'one',approvals:[],launched:[]}
  const scan=async({onVerified})=>{
    f.calls.push('scan')
    const entry=()=>({found:!f.absent,signature:f.status,wrapper:!!f.wrapper})
    for(const id of ['muse','gencode'])onVerified(id,(f.folder||'/fixtures')+'/'+id)
    return {platform:f.platform,muse:entry(),gencode:entry(),museApp:true,embedded:{found:true,signature:'failed'}}
  }
  f.handle=cliLogin({inspect:scan,inspectApp:async()=>({isDirectory:()=>true}),platform:'darwin',clock:()=>f.clock,
    identity:async()=>f.identity,
    run:async(cmd,args,options)=>{
      f.approvals.push({cmd,args})
      assert.equal(options.shell,false)
      assert.deepEqual(Object.keys(options.env),['PATH','LANG'])
      if(cmd===f.reject || (f.referenceFailed && args[2]==='/usr/bin/true'))throw Error('sensitive diagnostic')
    },
    launch:async(...args)=>{f.launched.push(args)}
  })
  f.scan=()=>f.handle('cliCheck',{localOnly:true})
  f.login=(id,ref,extra)=>f.handle('cliLogin',{id,ref,confirmed:true,...extra})
  return f
}

for(const id of ['muse','gencode'])test('CLI · '+id+' · double contrôle éditeur et signature, ouverture distincte de la connexion',async()=>{
  const f=fixture()
  const info=await f.scan()
  assert.equal(info[id].canLogin,true)
  assert.ok(!JSON.stringify(info).includes('fixtures'))
  assert.equal(info.manusApp,true)
  assert.ok(!('manus' in info))
  const {ref}=info[id]
  assert.deepEqual(f.launched,[])
  assert.deepEqual(await f.login(id,ref),{opened:true,connected:false})
  assert.deepEqual(f.launched,[[id,'/fixtures/'+id]])
  assert.equal(f.calls.length,2)
  assert.equal(f.approvals.filter(c=>c.cmd==='/usr/bin/codesign'&&c.args[2].includes('anchor apple generic')).length,4)
  assert.equal(f.approvals.filter(c=>c.cmd==='/usr/sbin/spctl').length,4)
  await assert.rejects(f.login(id,ref))
  assert.equal(f.launched.length,1)
  policy.validate('cliLogin',{id,ref,confirmed:true})
})

test('CLI · aucun lancement après substitution, contrôle refusé, expiration ou tentative de forcer une commande',async()=>{
  for(const change of [{status:'failed'},{status:'unknown'},{folder:'/Applications/Fake.app/Contents'},
    {wrapper:true},{absent:true},{platform:'linux'},{folder:'/different'},{identity:'other'},
    {reject:'/usr/bin/codesign'},{reject:'/usr/sbin/spctl'},{clock:121000}]){
    const f=fixture()
    const {ref}=(await f.scan()).gencode
    Object.assign(f,change)
    await assert.rejects(f.login('gencode',ref),e=>!e.message.includes('sensitive'))
    assert.deepEqual(f.launched,[])
  }
  const f=fixture()
  const {ref}=(await f.scan()).muse
  for(const extra of [{path:'/unknown'},{args:[]},{confirmed:false},{id:'manus'},{ref:null}]){
    await assert.rejects(f.login('muse',ref,extra))
  }
  assert.equal(f.launched.length,0)
  assert.throws(()=>policy.validate('cliRun',{}))
})

test('CLI · Terminal ne reçoit aucune clé, aucun texte de mission, ni accord automatique',()=>{
  for(const id of ['muse','gencode']){
    const script=loginScript(id,"/test/d'oscar/"+id,'/empty','/fake')
    assert.match(script,/codesign --verify --strict/)
    assert.match(script,/spctl --assess --type execute/)
    assert.match(script,/env -i HOME=/)
    assert.ok(script.includes("d'\\''oscar"))
    assert.doesNotMatch(script,/--yolo|--disable|API_KEY|\bexec ".*prompt|\bmanus\b/)
    assert.ok(script.endsWith(id==='muse'?"muse' --approval-mode untrusted --approval-judge off\n":"gencode' login\n"))
  }
  assert.throws(()=>loginScript('manus','/foo/manus','/tmp','/fake'))
  assert.throws(()=>loginScript('muse','/foo/muse\n','/tmp','/fake'))
})

test('CLI · interface native, détection avant consentement et aucune fausse confirmation',async()=>{
  const f=fixture(),calls=[],dialog={open:false}
  let html=''
  const c=createContext({dialog,document:{addEventListener(){}},window:{oscarNative:true},
    modal:(title,body,foot)=>{html=title+body+foot;dialog.open=true},
    btn:(id,title,i,cls,v,attr)=>'<button data-do="'+id+'" data-val="'+v+'" '+(attr||'')+'>'+title+'</button>',
    L:fr=>fr,icon:()=>'',rpc:(a,payload)=>{calls.push(a);return f.handle(a,structuredClone(payload))}})
  const src=readFileSync(new URL('../public/cli.js',import.meta.url),'utf8')
  runInContext(src,c)
  const act=runInContext('cliAct',c)
  await act('cliOpen','muse')
  assert.deepEqual(calls,['cliCheck'])
  assert.match(html,/CLI non confirmée/)
  assert.match(html,/Genspark Super App/)
  assert.match(html,/Approbations Muse Code/)
  assert.match(html,/MSP/)
  assert.match(html,/data-val="manus" disabled/)
  assert.match(html,/data-do="manusApi"/)
  assert.doesNotMatch(html,/data-do="manusOpen"/)
  assert.ok(html.indexOf('Muse Code')<html.indexOf('GenCode CLI'))
  await act('cliConnect','manus')
  assert.deepEqual(calls,['cliCheck'])
  await act('cliConnect','muse')
  assert.deepEqual(calls,['cliCheck','cliLogin'])
  assert.match(html,/\/login/)
  assert.match(html,/ne peut pas confirmer/)
  assert.equal(f.launched.length,1)
})

test('CLI · échec du témoin système avant le contrôle ou juste avant le lancement',async()=>{
  for(const id of ['muse','gencode']){
    const f=fixture()
    f.referenceFailed=true
    const blocked=await f.scan()
    assert.equal(blocked.trustCheckFailed,true)
    assert.equal(blocked[id].canLogin,false)
    assert.equal(blocked[id].ref,undefined)
    f.referenceFailed=false
    const eligible=await f.scan()
    assert.ok(eligible[id].ref)
    f.referenceFailed=true
    await assert.rejects(f.login(id,eligible[id].ref))
    assert.deepEqual(f.launched,[])
  }
})
