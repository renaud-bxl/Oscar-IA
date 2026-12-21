// Interactive authorization is explicitly requested by the user. The vendor
// client owns the browser flow. Oscar accepts only a completion signal.
import {spawn} from 'node:child_process'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const login = {
  openai:{args:['login']},
  claude:{args:['auth','login']},
  gemini:{args:['acp'],method:'oauth-personal'},
  mistral:{args:[],method:'browser-auth'}
}
export async function authorizeClient({id,binary,env,activeProcesses,signal}) {
  if(!Object.hasOwn(login,id)||!binary)throw Error('Client non disponible.')
  const {args,method}=login[id]
  const cwd=await mkdtemp(join(tmpdir(),'oscar-login-'))
  const error=new Error('Connexion non terminée. Réessaie ou consulte le guide du fournisseur.')
  let child
  try{
    signal.throwIfAborted()
    await new Promise((resolve,reject)=>{
      // Share the system keyring with probes without importing the user's Vibe profile.
      const loginEnv=id==='mistral'?{...env,VIBE_HOME:cwd,VIBE_TOKEN_STORE:'keyring'}:env
      child=spawn(binary,args,{cwd,env:loginEnv,windowsHide:true,stdio:method?['pipe','pipe','ignore']:'ignore',
        signal,killSignal:'SIGKILL'})
      activeProcesses.add(child)
      let done=false,seq=0,buffer='',size=0
      const finish=ok=>{
        if(done)return
        done=true
        child.stdin?.destroy()
        child.stdout?.destroy()
        if(child.exitCode===null&&!child.killed)child.kill('SIGKILL')
        if(ok)resolve()
        else reject(error)
      }
      child.once('error',()=>finish(false))
      child.once('close',code=>finish(!method&&code===0))
      if(!method)return
      const send=(name,params)=>child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:++seq,method:name,params})+'\n')
      child.stdin.on('error',()=>finish(false))
      child.stdout.on('error',()=>finish(false))
      child.stdout.setEncoding('utf8').on('data',chunk=>{
        size+=Buffer.byteLength(chunk)
        if(size>1024*1024)return finish(false)
        buffer+=chunk
        let pos
        while(!done&&(pos=buffer.indexOf('\n'))!==-1){
          const line=buffer.slice(0,pos).trim()
          buffer=buffer.slice(pos+1)
          if(!line)continue
          try{
            const msg=JSON.parse(line)
            if(!('id' in msg))continue
            if(msg.id!==seq||msg.error||msg.method||msg.jsonrpc!=='2.0')return finish(false)
            if(seq===1){
              if(msg.result?.protocolVersion!==1||!msg.result.authMethods?.some(m=>m.id===method))return finish(false)
              send('authenticate',{methodId:method})
            }else finish(seq===2&&Object.hasOwn(msg,'result'))
          }catch{return finish(false)}
        }
      })
      send('initialize',{protocolVersion:1,clientCapabilities:{},clientInfo:{name:'oscar-ia',version:'2.0.0-beta.10'}})
    })
    return true
  }catch{throw error}
  finally{
    activeProcesses.delete(child)
    await rm(cwd,{recursive:true,force:true,maxRetries:2}).catch(()=>{})
  }
}
