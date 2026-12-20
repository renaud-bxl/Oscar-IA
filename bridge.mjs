import http from 'node:http'
import fs from 'node:fs'
import {randomBytes} from 'node:crypto'
import {createInterface} from 'node:readline'
import {execFile} from 'node:child_process'
import {promisify} from 'node:util'
import {application} from './core.mjs'
import {providers,ask,installVibe,authorizeAgent} from './providers.mjs'
import {run} from './workflow.mjs'
import * as store from './store.mjs'
import * as engine from './engine.mjs'

const exec=(file,args)=>promisify(execFile)(file,args,{env:Object.fromEntries(Object.entries(process.env).filter(([k])=>!/(key|token|password|secret|auth_)/i.test(k)))})
async function pick(action){
  const dir=action==='folder'
  try{
    if(process.platform==='darwin')return (await exec('/usr/bin/osascript',['-e',dir?'POSIX path of (choose folder)':'POSIX path of (choose file)'])).stdout.trim()
    if(process.platform==='win32'){
      const ps='Add-Type -AssemblyName System.Windows.Forms; [Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $d=New-Object System.Windows.Forms.'+(dir?'FolderBrowserDialog':'OpenFileDialog')+'; if ($d.ShowDialog() -eq "OK") { $d.'+(dir?'SelectedPath':'FileName')+' }'
      return (await exec('powershell.exe',['-NoProfile','-NonInteractive','-STA','-Command',ps])).stdout.trim()
    }
    return (await exec('zenity',['--file-selection',...(dir?['--directory']:[])])).stdout.trim()
  }catch(e){if(e.code==='ENOENT')throw Error('Sélecteur indisponible. Saisis le chemin complet.');return ''}
}
const handle=application({providers,ask,run,engine,pick})
const docs=new Map(Object.entries({
  'agent-openai':'https://developers.openai.com/codex/auth/',
  'agent-claude':'https://code.claude.com/docs/en/setup',
  'agent-gemini':'https://antigravity.google/docs/cli/',
  'agent-mistral':'https://docs.mistral.ai/vibe/code/use-vibe-in-other-ides',
  'agent-deepseek':'https://github.com/deepseek-ai/deepseek-harness',
  openai:'https://platform.openai.com/api-keys',claude:'https://console.anthropic.com/settings/keys',
  gemini:'https://aistudio.google.com/apikey',muse:'https://dev.meta.ai/docs/quickstart',
  mistral:'https://console.mistral.ai/api-keys',deepseek:'https://platform.deepseek.com/api_keys',
  ollama:'https://ollama.com/download',lmstudio:'https://lmstudio.ai/download',
  oscar:'https://github.com/ggml-org/llama.cpp/releases',codex:'https://developers.openai.com/codex/cli'
}))
async function request(data){
  try{
    if(data.action==='authorizeAgent' && !process.argv.includes('--web')){
      return {id:data.id,value:await authorizeAgent(data.payload?.id)}
    }
    if(data.action==='installVibe' && !process.argv.includes('--web')){
      return {id:data.id,value:await installVibe()}
    }
    if(['catalog','download','progress','cancelDownload','modelLink'].includes(data.action)){
      if(data.action==='modelLink'){
        const url=store.source(data.payload?.id)
        if(!/^https:\/\/huggingface\.co\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+$/.test(url))throw Error('Modèle inconnu.')
        if(process.platform==='win32')await exec('rundll32.exe',['url.dll,FileProtocolHandler',url])
        else await exec(process.platform==='darwin'?'/usr/bin/open':'xdg-open',[url])
        return {id:data.id,value:true}
      }
      const value=data.action==='catalog'?await store.catalog(await engine.hardware()):
        data.action==='download'?await store.download(data.payload?.id):
        data.action==='cancelDownload'?await store.cancelDownload():store.progress()
      return {id:data.id,value:value??true}
    }
    if(data.action==='helpLink'){
      const url=docs.get(data.payload?.id)
      if(!url)throw Error('Lien indisponible.')
      if(process.platform==='win32')await exec('rundll32.exe',['url.dll,FileProtocolHandler',url])
      else await exec(process.platform==='darwin'?'/usr/bin/open':'xdg-open',[url])
      return {id:data.id,value:true}
    }
    const value=await handle(data.action,data.payload||{})
    return {id:data.id,value}
  }catch(e){return {id:data.id,error:String(e.message||e).slice(0,800)}}
}
let closing=false
async function exit(){
  if(closing)return
  closing=true
  try{await handle('shutdown');store.cancelDownload();await Promise.all([store.settled(),engine.stopModel()])}finally{process.exit(0)}
}
for(const s of ['SIGINT','SIGTERM','SIGHUP'])process.on(s,exit)
if(!process.argv.includes('--web')){
  const rl=createInterface({input:process.stdin})
  rl.on('line',async line=>{
    let data
    try{data=JSON.parse(line)}catch{return}
    process.stdout.write(JSON.stringify(await request(data))+'\n')
  })
  rl.on('close',exit)
}else{
  const token=randomBytes(32).toString('hex')
  const files=new Map(['index.html','app.js','style.css','graph.css','graph.js','i18n.js','i18n-ui.js','i18n-extra.js','i18n-logs.js','setup.js','setup.css','brands.js','store.js','store.css','logo.svg','art.js','pilot.js','pilot.css'].map(x=>['/'+x,x]))
  let origin
  const server=http.createServer(async(req,res)=>{
    const reject=(code=403)=>{res.writeHead(code);res.end()}
    try{
      if(req.headers.host!==origin.slice(7))return reject()
      res.setHeader('X-Frame-Options','DENY')
      res.setHeader('Referrer-Policy','no-referrer')
      res.setHeader('X-Content-Type-Options','nosniff')
      res.setHeader('Cache-Control','no-store')
      if(req.method==='POST' && req.url==='/rpc'){
        if(req.headers.origin!==origin||req.headers['x-oscar']!==token)return reject()
        let body=''
        req.setEncoding('utf8')
        for await(const part of req){body+=part;if(body.length>1000000)return reject(413)}
        res.setHeader('Content-Type','application/json; charset=utf-8')
        return res.end(JSON.stringify(await request(JSON.parse(body))))
      }
      const file=files.get(req.url==='/'?'/index.html':req.url)
      if(!file || req.method!=='GET')return reject(404)
      res.setHeader('Content-Type',({js:'text/javascript',css:'text/css',html:'text/html',svg:'image/svg+xml'})[file.split('.').pop()]+'; charset=utf-8')
      res.end(fs.readFileSync(new URL('./public/'+file,import.meta.url)))
    }catch{reject(400)}
  })
  server.listen(0,'127.0.0.1',()=>{
    origin='http://127.0.0.1:'+server.address().port
    const url=origin+'/#'+token
    console.log('OSCAR IA · Garde cette fenêtre ouverte. Ctrl+C pour quitter.\nAdresse privée de cette session : '+url)
    if(process.argv.includes('--no-open'))return
    const [cmd,args]=process.platform==='win32'?['rundll32.exe',['url.dll,FileProtocolHandler',url]]:process.platform==='darwin'?['open',[url]]:['xdg-open',[url]]
    exec(cmd,args).catch(()=>console.log('Ouvre le lien privé ci-dessus dans ton navigateur.'))
  })
}
