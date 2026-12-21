// Host-only inventory. No client invocation, file contents, shell, account
// lookup or PATH/diagnostics in the result. Presence never means readiness.
import * as hostFiles from 'node:fs/promises'
import {constants} from 'node:fs'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {homedir} from 'node:os'
import {posix,win32} from 'node:path'

const execute=promisify(execFile)
const unknown=()=>({found:false,signature:'unknown'})
const wrapperPath=/(?:^|[\\/])(?:node_modules|\.bin)(?:[\\/]|$)|\.(?:cmd|bat|ps1|[cm]?js|sh)$/i
const bundlePath=/(?:^|\/)[^/]+\.app(?:\/|$)/i

// Only verify an existing executable. Do not repair, re-sign or retry another
// candidate if the first one on PATH fails verification.
async function signature(file,run){
  if(!run)return 'unknown'
  try{
    await run('/usr/bin/codesign',['--verify','--strict',file],{
      env:{PATH:'/usr/bin:/bin',LANG:'C'},cwd:'/',shell:false,timeout:4000,maxBuffer:8192
    })
    return 'valid'
  }catch(error){
    return Number.isInteger(error?.code) && error.code>0 && !error.signal && !error.killed
      ? 'failed':'unknown'
  }
}

export async function cliPresence(options={}){
  const {platform=process.platform,env=process.env,home=homedir(),fs=hostFiles}=options
  const run=options.execFile??(fs===hostFiles?execute:null)
  const windows=platform==='win32', mac=platform==='darwin'
  const path=windows?win32:posix
  const result={platform,gencode:{...unknown(),wrapper:false},muse:{...unknown(),wrapper:false},
    embedded:unknown(),museApp:false}
  if(!windows && !mac && platform!=='linux')return result

  // Skip relative entries, empty components, UNC shares and device paths.
  const absolute=s=>typeof s==='string' && !/[\0\r\n]/.test(s) &&
    (windows?/^[a-z]:[\\/]/i.test(s):s.startsWith('/') && !s.startsWith('//'))
  const dirs=new Set()
  function add(root,...parts){
    if(!absolute(root))return
    const dir=path.join(root,...parts)
    if(!mac || !bundlePath.test(dir))dirs.add(dir)
  }
  const search=env.PATH??(windows?env.Path??env.path:'')
  for(const entry of (search||'').split(path.delimiter)){
    add(windows?entry.replace(/^"([^"]+)"$/,'$1'):entry)
  }
  add(home,'.local','bin')
  add(home,'bin')
  add(home,'.muse','bin')
  add(home,'.gencode','bin')
  add(home,'.bun','bin')
  if(windows){
    add(env.APPDATA,'npm')
    add(home,'AppData','Roaming','npm')
    add(home,'scoop','shims')
    add(env.LOCALAPPDATA,'Microsoft','WinGet','Links')
    add(env.ProgramFiles,'nodejs')
    for(const name of ['GenCode','Muse Code']){
      add(env.LOCALAPPDATA,'Programs',name,'bin')
      add(env.ProgramFiles,name,'bin')
    }
  }else{
    add(home,'.npm-global','bin')
    if(mac)add('/opt/homebrew/bin')
    else add('/home','linuxbrew','.linuxbrew','bin') // standard shared Linuxbrew prefix
    add('/usr/local/bin')
    add('/usr/bin')
    add('/bin')
  }

  async function candidate(file,embedded=false,name){
    try{
      if(!(await fs.stat(file)).isFile())return
      const target=await fs.realpath(file)
      if(!absolute(target) || (mac && !embedded && bundlePath.test(target)))return
      if(wrapperPath.test(file) || wrapperPath.test(target))return {found:true,signature:'unknown',wrapper:true}
      if(windows && !/\.exe$/i.test(target))return
      if(!windows)await fs.access(target,constants.X_OK)
      const verification=mac?await signature(target,run):'unknown'
      if(!embedded && verification==='valid' && path.basename(target)===name)options.onVerified?.(name,target)
      return {found:true,signature:verification}
    }catch{} // Missing, inaccessible or broken link. Never echo the host path.
  }
  async function standalone(name){
    const state=result[name]
    for(const dir of dirs){
      for(const suffix of windows?['.exe','.cmd','.bat','.ps1']:['']){
        const match=await candidate(path.join(dir,name+suffix),false,name)
        if(match?.found){Object.assign(state,match);return}
      }
    }
  }
  async function applications(){
    if(!mac)return
    const roots=['/Applications']
    if(absolute(home))roots.push(path.join(home,'Applications'))
    for(const root of roots){
      if(!result.museApp){
        try{result.museApp=(await fs.stat(path.join(root,'Muse.app'))).isDirectory()}catch{}
      }
      if(!result.embedded.found){
        const file=path.join(root,'Genspark Super App.app','Contents','Resources','opencode','gencode')
        const match=await candidate(file,true)
        if(match?.found && !match.wrapper)result.embedded=match
      }
    }
  }
  await Promise.all([standalone('gencode'),standalone('muse'),applications()])
  return result
}
