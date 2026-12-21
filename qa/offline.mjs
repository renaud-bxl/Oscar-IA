// Test-only preload, never imported from the application.
import {Socket} from 'node:net'
import {appendFileSync,readFileSync} from 'node:fs'
import {join} from 'node:path'
import {homedir} from 'node:os'
import assert from 'node:assert/strict'
if(process.env.OSCAR_FIXTURES!=='isolated')throw Error('Isolated fixture directory required')
const journal=join(homedir(),'journal.log')
const mark=x=>appendFileSync(journal,x+'\n')
// Only a scenario name crosses the filesystem. Never log the body or headers.
const scenario=()=>readFileSync(join(homedir(),'sb-fixture'),'utf8')
function connectReply(){
  const identity={ok:true,assistant:'Oscar'}
  const error={ok:false,detail:'SB_PRIVATE_TEST_DETAIL'}
  switch(scenario()){
    case '401':return Response.json({error:'Unauthorized'},{status:401})
    case '403':return Response.json(error,{status:403})
    case 'bad-json':return new Response('{"ok":',{headers:{'Content-Type':'application/json'}})
    case 'bad-rights':return Response.json({...identity,can_read:'true',can_write:false})
    case 'unavailable':throw Error('SB_PRIVATE_TEST_DETAIL')
    case 'restricted':return Response.json({...identity,can_read:false,can_write:false})
    case 'read':return Response.json({...identity,can_read:true,can_write:false})
    case 'write':return Response.json({...identity,can_read:false,can_write:true})
    case 'both':return Response.json({...identity,can_read:true,can_write:true})
    default:mark('blocked');throw Error('Unknown fixture')
  }
}
Socket.prototype.connect=function(){mark('blocked');throw Error('No network during test')}
globalThis.fetch=async (url,options={})=>{
  const u=new URL(url)
  const json=Response.json.bind(Response)
  if(u.hostname==='127.0.0.1')return json({data:[],models:[]})
  assert.equal(options.redirect,'error')
  const data=options.body?JSON.parse(options.body):{}
  if(u.href==='https://second-brain.yconlab.net/api/public-routes/oscar'){
    const headers=new Headers(options.headers)
    assert.ok(options.method==='POST' && options.credentials==='omit' && options.cache==='no-store' &&
      options.referrerPolicy==='no-referrer' && headers.get('Content-Type')==='application/json' &&
      !headers.has('Authorization') && !headers.has('Cookie') &&
      /^os_[a-f0-9]{48}$/.test(headers.get('X-Oscar-Key')) && !/os_[a-f0-9]{48}/i.test(options.body),
      'Unexpected Second Brain request')
    const result={ok:true,assistant:'Oscar'}
    if(data.action==='connect'){
      assert.deepEqual(Object.keys(data),['action'])
      mark('connect')
      return connectReply()
    }
    if(data.action==='remember'){
      mark('remember')
      assert.ok(!JSON.stringify(data).includes('LOCAL_ONLY'))
      assert.ok(data.content.includes('SYNTHETIC_42'))
      return json({title:data.title,duplicate:false,id:'fake-1',stored_at:'2026-01-01T10:00:00Z'})
    }
    if(data.action==='search'){
      mark('search')
      assert.ok(data.query==='Fictif')
      assert.equal(data.limit,10)
      assert.ok(!Object.hasOwn(data,'cursor'))
      return json({memories:[{title:'Palette',content:'Fictif A'}],count:1,next_cursor:'FICTITIOUS_CURSOR',has_more:true})
    }
  }
  if(u.origin==='https://api.manus.ai'){
    const action=u.pathname.split('/').pop()
    mark(action)
    if(action==='user.me')return json({ok:true,user_id:'fictitious'})
    if(action==='task.create'){
      assert.equal(data.share_visibility,'private')
      assert.equal(data.clear_connectors,true)
      assert.ok(!JSON.stringify(data).includes('LOCAL_ONLY'))
      return json({ok:true,task_id:'fake-2',share_visibility:'private'})
    }
    if(action==='task.listMessages')return json({ok:true,task_id:'fake-2',has_more:false,
      messages:[{type:'assistant_message',assistant_message:{content:'FICTIVE'}}]})
  }
  if(u.href==='https://api.meta.ai/v1/responses'){
    mark('meta')
    return json({output:[{type:'message',content:[{type:'output_text',text:'OK'}]}]})
  }
  if(u.href==='https://www.genspark.ai/api/v1/chat/completions'){
    mark('router')
    return json({choices:[{message:{content:'OK'},finish_reason:'stop'}]})
  }
  mark('blocked')
  throw Error('Request outside fixture')
}
