// Opt-in inventory. Query Launch Services by bundle ID, never by window
// title, command line or account. Never start, message or connect to an app.
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {homedir} from 'node:os'
import {access,constants,stat} from 'node:fs/promises'
import {join} from 'node:path'

const products=[
  ['Genspark Super App','ai.mainfunc.genspark.aio'],
  ['Genspark','ai.mainfunc.genspark.browser.beta'],
  ['Genspark Speakly','ai.mainfunc.genspark.voice.beta']
]
// Literal program, no renderer-controlled arguments or script fragments.
const program=`
ObjC.import('AppKit')
function active(id){return $.NSRunningApplication.runningApplicationsWithBundleIdentifier(id).count>0}
const visible=active('com.apple.finder')||active('com.apple.dock')
JSON.stringify(${JSON.stringify(products)}.map(function(item){
  const name=item[0], id=item[1], running=active(id)
  const known=$.NSWorkspace.sharedWorkspace.URLForApplicationWithBundleIdentifier(id)
  const installed=running || Boolean(known.path?.js) || ['/Applications/', $.NSHomeDirectory().js+'/Applications/'].some(function(dir){
    const app=$.NSBundle.bundleWithPath(dir+name+'.app')
    return app.bundleIdentifier?.js===id
  })
  return {installed:installed,running:running?true:visible?false:null}
}))`
async function localApps(){
  const {stdout}=await promisify(execFile)('/usr/bin/osascript',['-l','JavaScript','-e',program],
    {timeout:3000,maxBuffer:4096,env:{PATH:'/usr/bin:/bin',HOME:homedir()}})
  return JSON.parse(stdout)
}
async function executable(file){
  if(!(await stat(file)).isFile())return false
  await access(file,constants.X_OK)
  return true
}
// Only exact executable names. The bundled gsk-cli directory isn't a CLI.
// Never run a command to obtain a version or inspect account state.
async function cliPresent(name,{home=homedir(),probe=executable}={}){
  const paths=name==='embedded'
    ? ['/Applications',join(home,'Applications')].map(dir=>
      join(dir,'Genspark Super App.app','Contents','Resources','opencode','gencode'))
    : ['/opt/homebrew/bin','/usr/local/bin',join(home,'.local','bin')].map(dir=>join(dir,name))
  let unknown=false
  for(const path of paths){
    try{
      if(await probe(path))return true
    }catch(error){if(!['ENOENT','ENOTDIR'].includes(error?.code))unknown=true}
  }
  return unknown?null:false
}
export async function inspectGenspark(payload,{platform=process.platform,apps=localApps,cli=cliPresent,home,probe}={}){
  if(payload?.localOnly!==true||Object.getPrototypeOf(payload)!==Object.prototype||
    !Object.hasOwn(payload,'localOnly')||Reflect.ownKeys(payload).length!==1)throw Error('Détection locale uniquement.')
  const result={supported:platform==='darwin',connected:false,apps:[],embedded:null,cli:null,gsk:null}
  if(!result.supported)return result
  let rows
  try{rows=await apps()}catch{}
  const flag=value=>typeof value==='boolean'?value:null
  result.apps=products.map(([name],i)=>{
    const item=rows?.[i],running=flag(item?.running)
    return {name,installed:running===true?true:flag(item?.installed),running}
  })
  for(const [field,name] of [['embedded','embedded'],['cli','gencode'],['gsk','gsk']]){
    try{result[field]=flag(await cli(name,{home,probe}))}catch{}
  }
  return result
}
