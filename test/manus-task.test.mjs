import {test} from 'node:test'
import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {manusTasks} from '../manus-task.mjs'

const taskId='fictitious-task'
const prompt='Trois idées pour une affiche <bleu>.'
const page={ok:true,task_id:taskId,has_more:false,messages:[
  {type:'user_message',user_message:{content:'omitted'}},
  {type:'assistant_message',assistant_message:{content:'Essai <réponse>',attachments:[{url:'https://example.invalid'}]}},
  {type:'status_update',status_update:{agent_status:'stopped'}}
]}
function fixture(t){
  const key=randomUUID()
  const f={calls:[],now:10,key,reply:page,auth:{ok:true,user_id:'fictitious',email:'omitted'},
    created:{ok:true,task_id:taskId,share_visibility:'private'}}
  const service=manusTasks({now:()=>f.now,fetchImpl:async(url,options)=>{
    assert.ok(options.headers['x-manus-api-key']===key)
    assert.equal(new URL(url).origin,'https://api.manus.ai')
    assert.equal(options.redirect,'error')
    assert.ok(!url.includes(key))
    f.calls.push({method:options.method,url:new URL(url),body:options.body&&JSON.parse(options.body)})
    if(url.endsWith('/user.me'))return Response.json(f.auth)
    if(url.endsWith('/task.create')){
      if(f.fail)throw Error(key)
      return Response.json(f.created)
    }
    if(new URL(url).pathname==='/v2/task.listMessages')return Response.json(f.reply)
    assert.fail('Unexpected endpoint')
  }})
  t.after(service.close)
  f.call=(op,d={})=>service.handle({op,...d})
  f.verify=()=>f.call('verify',{key})
  f.prepare=async()=>{const {ref}=await f.call('preview',{prompt});return {ref,cost:true,content:true}}
  return f
}

test('Manus API · one user action per request, no attachment, no account fields saved or returned',async t=>{
  const f=fixture(t)
  assert.deepEqual(await f.call('status'),{ok:true,tracking:false,connected:false})
  assert.equal((await f.call('read')).ok,false)
  assert.equal(f.calls.length,0)
  assert.deepEqual(await f.verify(),{ok:true,tracking:false,connected:true})
  const d=await f.prepare()
  assert.equal((await f.call('send',{...d,cost:false})).ok,false)
  assert.equal((await f.call('send',{...d,content:'yes'})).ok,false)
  assert.equal(f.calls.length,1)
  const result=await f.call('send',{...d,prompt:'IGNORE',execution_environment:{},project_id:'ignored'})
  assert.deepEqual(result,{ok:true,tracking:true,connected:true})
  assert.equal((await f.call('send',d)).ok,false)
  assert.deepEqual(f.calls.map(c=>[c.method,c.url.pathname]),[['GET','/v2/user.me'],['POST','/v2/task.create']])
  assert.deepEqual(f.calls[1].body,{message:{content:prompt},clear_connectors:true,share_visibility:'private',interactive_mode:true})
  assert.deepEqual(await f.call('read'),{ok:true,state:'stopped',messages:['Essai <réponse>'],more:false})
  assert.equal(f.calls[2].url.searchParams.get('task_id'),taskId)
  assert.equal(f.calls[2].url.searchParams.get('verbose'),'false')
  assert.equal((await f.call('forget',{confirmed:true})).tracking,false)
  assert.equal((await f.call('read')).ok,false)
  assert.equal((await f.call('disconnect')).connected,false)
  assert.equal(f.calls.length,3)
})

test('Manus API · preview expiry, disconnect, changes and cancellation block a stale POST',async t=>{
  const f=fixture(t)
  await f.verify()
  for(const bad of ['',f.key,'long'.repeat(1001),'a\u202Eb'])assert.equal((await f.call('preview',{prompt:bad})).ok,false)
  const a=await f.prepare()
  f.now+=300000
  assert.equal((await f.call('send',a)).ok,false)
  const b=await f.prepare(),c=await f.prepare()
  assert.equal((await f.call('send',b)).ok,false)
  await f.call('discard',c)
  assert.equal((await f.call('send',c)).ok,false)
  const d=await f.prepare()
  await f.call('disconnect')
  await f.verify()
  assert.equal((await f.call('send',d)).ok,false)
  assert.ok(f.calls.every(c=>c.method==='GET'))
})

test('Manus API · failed or ambiguous creation is never retried or exposed',async t=>{
  const f=fixture(t)
  await f.verify()
  f.fail=true
  const d=await f.prepare()
  const pending=f.call('send',d)
  assert.equal((await f.call('send',d)).ok,false)
  assert.deepEqual(await pending,{ok:false,error:'uncertain'})
  assert.equal((await f.call('send',d)).ok,false)
  assert.equal(f.calls.filter(c=>c.method==='POST').length,1)
  f.fail=false
  f.created.share_visibility='public'
  assert.deepEqual(await f.call('send',await f.prepare()),{ok:false,error:'uncertain'})
  assert.equal((await f.call('status')).tracking,false)
})

test('Manus API · manual pages, waiting states and task identifiers are checked',async t=>{
  const f=fixture(t)
  await f.verify()
  await f.call('send',await f.prepare())
  f.reply={...page,messages:[{type:'status_update',status_update:{agent_status:'waiting'}}],has_more:true,next_cursor:'next'}
  assert.deepEqual(await f.call('read'),{ok:true,state:'waiting',more:true,messages:[]})
  assert.equal(f.calls.length,3)
  f.reply={...page,task_id:'other'}
  assert.deepEqual(await f.call('read'),{ok:false,error:'read'})
  assert.equal(f.calls.at(-1).url.searchParams.get('cursor'),'next')
  f.reply={...page,messages:[{type:'assistant_message',assistant_message:{content:f.key}}]}
  assert.deepEqual(await f.call('read'),{ok:false,error:'read'})
  f.reply=page
  assert.equal((await f.call('read')).state,'stopped')
})

const ui=readFileSync(new URL('../public/manus.js',import.meta.url),'utf8')
for(const lang of ['fr','en','nl'])test('Manus API · input, preview, approval and manual result · '+lang,async t=>{
  const f=fixture(t)
  let html=''
  const dialog={open:false},els={},window={oscarNative:true}
  const context=createContext({window,base:{simulation:false},dialog,document:{addEventListener(){}},
    btn:(action,title)=>'<button data-do="'+action+'">'+title+'</button>',
    L:(fr,en,nl)=>({fr,en,nl})[lang],icon:()=>'',e:s=>String(s).replaceAll('<','&lt;').replaceAll('>','&gt;'),
    modal:(title,body,foot)=>{html=title+body+foot;dialog.open=true},
    $:q=>els[q],rpc:(action,args)=>{assert.equal(action,'manusApi');const {op,...d}=structuredClone(args);return f.call(op,d)}})
  runInContext(ui,context)
  const {act,card}=runInContext('({act:manusAct,card:manusCard})',context)
  assert.match(card(),/cliOpen/)
  assert.match(card(),/manusApi/)
  await act('manusApi')
  assert.match(html,/type="password"/)
  assert.equal(f.calls.length,0)
  els['#manusKey']={value:f.key}
  await act('manusApiVerify')
  assert.equal(els['#manusKey'].value,'')
  assert.match(html,/manusText/)
  els['#manusText']={value:prompt}
  await act('manusApiPreview')
  assert.match(html,/&lt;bleu&gt;/)
  await act('manusApiSend')
  assert.equal(f.calls.length,1)
  els['#manusApiContent']=els['#manusApiCost']={checked:true}
  await act('manusApiSend')
  assert.equal(f.calls.length,2)
  await act('manusApiRead')
  assert.match(html,/Essai &lt;réponse&gt;/)
  assert.doesNotMatch(html,/omitted|example.invalid/)
  assert.ok(!html.includes(f.key))
  await act('manusApiDisconnect')
  context.base.simulation=true
  assert.doesNotMatch(card(),/manusApi/)
  await act('manusApi')
  assert.equal(f.calls.length,3)
})
