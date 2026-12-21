// Manual, isolated Manus cloud tasks. No provider, project or CLI integration.
// https://open.manus.im/docs/v2/task.create · task.listMessages · user.me
import {randomUUID} from 'node:crypto'

const origin='https://api.manus.ai/v2/'
const maxBytes=512*1024
const refused=error=>({ok:false,error})
const unsafe=/[\x00-\x08\x0b-\x1f\x7f\u202a-\u202e\u2066-\u2069]/
const validPrompt=value=>typeof value==='string' && value.trim().length>0 && value.length<=4000 &&
  value.isWellFormed() && !unsafe.test(value) &&
  !/-----BEGIN [^-]*PRIVATE KEY-----|\bBearer\s+\S+|\b[\w-]*(?:api[_-]?key|password|access[_-]?token|client[_-]?secret)\s*[:=]\s*\S+/i.test(value)

async function json(response){
  if(response.status!==200 || response.redirected || !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')) ||
     Number(response.headers.get('content-length'))>maxBytes)throw Error()
  let size=0
  const parts=[]
  for await(const part of response.body){
    size+=part.byteLength
    if(size>maxBytes)throw Error()
    parts.push(part)
  }
  const value=JSON.parse(Buffer.concat(parts).toString('utf8'))
  if(value?.ok!==true)throw Error()
  return value
}

export function manusTasks({fetchImpl=globalThis.fetch,now=Date.now}={}){
  let key,active,task,draft,expiry,previewTimer,busy=false
  function discard(){
    clearTimeout(previewTimer)
    draft=undefined
  }
  function close(){
    active?.abort()
    active=undefined
    clearTimeout(expiry)
    discard()
    key=task=undefined
  }
  const status=()=>({ok:true,connected:!!key,tracking:!!task})
  async function request(route,credential,body){
    const controller=active=new AbortController()
    try{
      const url=origin+route
      const response=await fetchImpl(url,{
        method:body?'POST':'GET',redirect:'error',cache:'no-store',credentials:'omit',
        headers:{Accept:'application/json','x-manus-api-key':credential,...(body?{'Content-Type':'application/json'}:{})},
        body:body?JSON.stringify(body):undefined,
        signal:AbortSignal.any([controller.signal,AbortSignal.timeout(30_000)])
      })
      if(response.url && response.url!==url)throw Error()
      const result=await json(response)
      if(active!==controller)throw Error()
      return result
    }finally{
      if(active===controller)active=undefined
    }
  }
  async function read(){
    const query=new URLSearchParams({task_id:task.id,verbose:'false',limit:'50'})
    if(task.cursor)query.set('cursor',task.cursor)
    const page=await request('task.listMessages?'+query,key)
    if(page.task_id!==task.id || !Array.isArray(page.messages) || page.messages.length>50 ||
      typeof page.has_more!=='boolean')throw Error()
    const messages=[]
    let state=task.state
    for(const entry of page.messages){
      if(entry?.type==='status_update'){
        const s=entry.status_update?.agent_status
        if(!['running','waiting','error','stopped'].includes(s))throw Error()
        state=s
      }
      if(entry?.type==='error_message')state='error'
      if(entry?.type==='user_stop')state='stopped'
      if(entry?.type==='assistant_message'){
        const content=entry.assistant_message?.content
        if(content==null || content==='')continue
        if(typeof content!=='string' || content.includes(key))throw Error()
        messages.push(content.replace(/[\u202a-\u202e\u2066-\u2069]/g,''))
      }
    }
    // Never auto-poll or fetch attachments. A later manual refresh revisits the
    // last page so that a task still running can produce more events.
    if(page.has_more){
      const cursor=page.next_cursor
      if(typeof cursor!=='string' || !cursor || cursor.length>2000 ||
        cursor.includes(key) || cursor===task.cursor || unsafe.test(cursor))throw Error()
      task.cursor=cursor
    }
    task.state=state
    return {ok:true,state,messages,more:page.has_more}
  }
  async function handle(d){
    if(!d || typeof d!=='object' || Object.getPrototypeOf(d)!==Object.prototype)return refused('invalid')
    if(d.op==='disconnect'){close();return status()}
    if(d.op==='discard'){
      if(draft && draft.ref===d.ref)discard()
      return status()
    }
    if(busy)return refused('busy')
    if(d.op==='status')return status()
    busy=true
    try{
      if(d.op==='verify'){
        if(key || typeof d.key!=='string' || !/^[\x21-\x7e]{8,1024}$/.test(d.key))return refused('auth')
        // Drop all profile fields, including the account name and email.
        const user=await request('user.me',d.key)
        if(typeof user.user_id!=='string' || !user.user_id.trim())return refused('auth')
        key=d.key
        expiry=setTimeout(close,3600_000).unref()
        return status()
      }
      if(!key)return refused('auth')
      if(d.op==='read' && task)return await read()
      if(d.op==='forget' && d.confirmed===true){task=undefined;return status()}
      if(d.op==='preview' && !task){
        discard()
        if(!validPrompt(d.prompt) || d.prompt.includes(key))return refused('text')
        draft={ref:randomUUID(),text:d.prompt,expires:now()+300_000}
        previewTimer=setTimeout(discard,300_000).unref()
        return {ok:true,ref:draft.ref,text:draft.text}
      }
      if(d.op==='send' && !task){
        if(!draft || d.ref!==draft.ref || d.content!==true || d.cost!==true ||
           now()>=draft.expires)return refused('approval')
        const content=draft.text
        discard() // consume before the only POST, even on timeout
        const result=await request('task.create',key,{
          message:{content},clear_connectors:true,share_visibility:'private',interactive_mode:true
        })
        if(!/^[A-Za-z0-9_-]{1,256}$/.test(result.task_id) || typeof result.task_id!=='string' ||
          result.task_id.includes(key) || result.task_id==='agent-default-main_task' ||
          result.share_visibility!=='private' || result.share_url)throw Error()
        task={id:result.task_id,state:'unknown'}
        return status()
      }
      return refused('invalid')
    }catch{
      if(d.op==='send')return refused('uncertain')
      return refused(d.op==='verify'?'auth':'read')
    }finally{busy=false}
  }
  return {handle,close}
}
