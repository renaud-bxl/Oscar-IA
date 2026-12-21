// The renderer can select a documented provider, never a path or a command.
// Real login is a user action limited to native macOS. No prompts, project
// files, API credentials or terminal output travel through this interface.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {mkdtemp,writeFile,rm,stat,realpath} from 'node:fs/promises'
import {join,basename} from 'node:path'
import {tmpdir,homedir} from 'node:os'
import {randomUUID} from 'node:crypto'
import {cliPresence} from './cli-presence.mjs'

const runFile=promisify(execFile)
const ids=['muse','gencode']
// Conservative pins from the corresponding desktop publishers on this Mac.
// A CLI with a different publisher needs an independent review.
const teams={muse:'V9WTTPBFK9',gencode:'TC7CATC2Z2'}
const systemPath='/usr/bin:/bin:/usr/sbin:/sbin'
const options={shell:false,cwd:'/',timeout:6000,maxBuffer:16384,env:{PATH:systemPath,LANG:'C'}}
const requirement=id=>'anchor apple generic and certificate 1[field.1.2.840.113635.100.6.2.6] exists and certificate leaf[field.1.2.840.113635.100.6.1.13] exists and certificate leaf[subject.OU] = "'+teams[id]+'"'
const guard=(ok)=>{if(!ok)throw Error('CLI · vérification nécessaire.')}
const quoted=s=>"'"+s.replaceAll("'","'\\''")+"'"
const checkPath=file=>typeof file==='string' && /^\/[^/]/.test(file) && !/[\x00-\x1f\x7f]/.test(file)
const fields=(d,names)=>d && Object.getPrototypeOf(d)===Object.prototype &&
  Object.keys(d).length===names.length && names.every(k=>Object.hasOwn(d,k))
async function identify(file){
  guard(await realpath(file)===file)
  const info=await stat(file,{bigint:true})
  guard(info.isFile() && !(info.mode & 0o022n))
  return [info.dev,info.ino,info.size,info.ctimeNs].join(':')
}

// Terminal supplies the interactive TTY required by Muse Code and the device
// flow. Recheck the binary in the terminal too. Never pass a project path,
// a shell profile, an API-key override, a prompt or a blanket approval.
export function loginScript(id,file,dir,home){
  guard(ids.includes(id) && checkPath(file) && basename(file)===id && checkPath(dir) && checkPath(home))
  const cmd=quoted(file)
  return [
    '#!/bin/sh','set -eu','umask 077','export PATH='+systemPath,
    'cd '+quoted(dir),
    '/bin/rm -f ./Oscar-Login.command',
    '/usr/bin/codesign --verify --strict '+quoted('-R='+requirement(id))+' '+cmd,
    '/usr/sbin/spctl --assess --type execute '+cmd,
    'exec /usr/bin/env -i HOME='+quoted(home)+' PATH='+systemPath+' TERM=xterm-256color LANG=en_US.UTF-8 '+cmd+
      (id==='muse'?' --approval-mode untrusted --approval-judge off':' login'),''
  ].join('\n')
}
async function terminal(id,file){
  const dir=await mkdtemp(join(tmpdir(),'oscar-login-'))
  const script=join(dir,'Oscar-Login.command')
  try{
    await writeFile(script,loginScript(id,file,dir,homedir()),{mode:0o700,flag:'wx'})
    await runFile('/usr/bin/open',['-b','com.apple.Terminal',script],options)
    // Remove an unopened launcher. Never delete files created by the client.
    setTimeout(async()=>{
      await rm(script,{force:true}).catch(()=>{})
      const {rmdir}=await import('node:fs/promises')
      await rmdir(dir).catch(()=>{})
    },120000).unref()
  }catch{await rm(script,{force:true}).catch(()=>{});throw Error('Terminal indisponible.')}
}

export function cliLogin({inspect=cliPresence,run=runFile,identity=identify,launch=terminal,
    platform=process.platform,clock=Date.now,inspectApp=stat}={}){
  let pending=new Map(),busy=false
  async function local(){
    const paths=new Map()
    const info=await inspect({onVerified:(id,target)=>paths.set(id,target)})
    const mac=platform==='darwin' && info.platform==='darwin'
    async function app(name){
      if(!mac)return false
      for(const root of ['/Applications',join(homedir(),'Applications')]){
        try{if((await inspectApp(join(root,name+'.app'))).isDirectory())return true}catch{}
      }
      return false
    }
    const result={...info,manusApp:await app('Manus Studio') || await app('Manus Desktop'),gensparkApp:await app('Genspark Super App') || await app('Genspark')}
    const grants=new Map()
    // A failure even on the system reference makes this environment
    // unsuitable to establish trust. The probe never authorizes a client.
    if(mac && [info.embedded,info.muse,info.gencode].some(x=>x?.found)){
      try{await run('/usr/bin/codesign',['--verify','--strict','/usr/bin/true'],options)}
      catch{result.trustCheckFailed=true}
    }
    for(const id of ids){
      const entry=result[id]={...info[id],canLogin:false}
      const path=paths.get(id)
      if(!mac || result.trustCheckFailed || entry.found!==true || entry.wrapper || entry.signature!=='valid' ||
        !checkPath(path) || basename(path)!==id || /\.app\//i.test(path))continue
      try{
        const fingerprint=await identity(path)
        await run('/usr/bin/codesign',['--verify','--strict','-R='+requirement(id),path],options)
        await run('/usr/sbin/spctl',['--assess','--type','execute',path],options)
        guard(await identity(path)===fingerprint)
        const ref=randomUUID()
        grants.set(id,{ref,path,fingerprint,until:clock()+120000})
        entry.canLogin=true
        entry.ref=ref
      }catch{entry.blocked=true}
    }
    return {result,grants}
  }
  return async function handle(action,d){
    guard(!busy)
    busy=true
    try{
      if(action==='cliCheck'){
        guard(fields(d,['localOnly'])&&d.localOnly===true)
        pending.clear()
        const {result,grants}=await local()
        pending=grants
        return result
      }
      guard(action==='cliLogin' && fields(d,['id','ref','confirmed']) && ids.includes(d.id) && d.confirmed===true)
      const grant=pending.get(d.id)
      pending.clear()
      guard(grant && grant.ref===d.ref && clock()<grant.until)
      const current=(await local()).grants.get(d.id)
      guard(current && grant.path===current.path && grant.fingerprint===current.fingerprint && clock()<grant.until)
      await launch(d.id,current.path)
      return {opened:true,connected:false}
    }catch{throw Error('CLI · contrôle refusé ou expiré. Vérifie le client et sa signature.')}
    finally{busy=false}
  }
}
