// The bridge owns a single temporary, offline workspace. There is deliberately
// no production transport, credential parameter, project object or tool router.
import {randomUUID} from 'node:crypto'
import {chatPlan,sendChat,chatMock} from './muse-chat.mjs'
import {imagePlan,sendImage,imageMock} from './muse-image.mjs'
import {videoPlan,createVideo,pollVideo,downloadVideo,videoMock} from './muse-video.mjs'
import {voicePlan,sendVoice,voiceMock} from './muse-voice.mjs'
import {computerPlan,simulateComputer} from './muse-computer.mjs'
import {samPlan,sendSam,samMock} from './muse-sam.mjs'

const validity=5*60_000
const actions=['museOpen','museClose','musePreview','museDiscard','museCommit','musePoll','museDownload']
export const museActions=new Set(actions)
const invalid='Muse · demande refusée. Vérifie le contenu et l’estimation puis recommence.'
const check=value=>{if(!value)throw Error(invalid)}
const fields=(d,names)=>check(d && Object.getPrototypeOf(d)===Object.prototype &&
  Object.keys(d).length===names.length && names.every(k=>Object.hasOwn(d,k)))
const inputFields=new Map([
  ['chat',['prompt','model','maxOutput','turns']],
  ['image',['prompt','model','size','source','n']],
  ['video',['prompt','ratio','duration','source']],
  ['computer',[]],['transcribe',[]],['realtime',[]],['sam',['source','prompt']]
])
function build(d,s){
  const names=inputFields.get(d.kind)
  check(names)
  fields(d,['session','kind',...names,...(d.kind==='chat'&&Object.hasOwn(d,'attachment')?['attachment']:[])])
  const {kind,prompt,model,maxOutput,turns,size,n,source,ratio,duration}=d
  if(names.includes('prompt')){
    // Best-effort detection only. Do not copy any content into an error.
    check(typeof prompt==='string' && !/-----BEGIN [^-]*PRIVATE KEY-----|\bBearer\s+\S+|\b[\w-]*(?:api[_-]?key|password|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*\S+/i.test(prompt))
  }
  switch(kind){
    case 'chat':{
      check(Array.isArray(turns) && turns.length<=12 && new Set(turns).size===turns.length)
      const selected=s.turns.filter(t=>turns.includes(t.id))
      check(selected.length===turns.length)
      const history=selected.flatMap(t=>[{role:'user',content:t.prompt},{role:'assistant',content:t.answer}])
      return chatPlan({prompt,model,maxOutput,history,attachment:d.attachment??'none'})
    }
    case 'image':return imagePlan({prompt,model,size,n,source})
    case 'video':return videoPlan({prompt,ratio,duration,source})
    case 'realtime':case 'transcribe':return voicePlan({kind})
    case 'computer':return computerPlan()
    case 'sam':return samPlan({source,prompt})
  }
}
function quote(kind,plan){
  const base={usd:plan.usd,currency:'USD',scope:'request'}
  if(kind==='chat'||kind==='computer')return {...base,scope:'estimate',inputTokens:plan.inputTokens,maxOutput:plan.maxOutput,
    mediaTokens:plan.mediaTokens??0}
  if(kind==='video')return {...base,inputSeconds:plan.inputSeconds,outputSeconds:plan.body.duration}
  if(kind==='realtime')return {...base,scope:'session-only',seconds:plan.seconds,includesSilence:true,
    delegation:false,extraModelTokensBilledSeparately:true,extraUsdPerSearch:0.0025}
  return base
}
export function museLab({clock=Date.now}={}){
  let active
  function discard(s){
    clearTimeout(s.timer)
    s.pending=null
  }
  function close(){
    if(!active)return
    discard(active)
    active.turns.length=0
    active.job=null
    active=null
  }
  async function simulate(s,{kind,plan}){
    switch(kind){
      case 'chat':{
        const {text}=await sendChat(chatMock(),plan)
        const turn={id:randomUUID(),prompt:plan.body.input.at(-1).content[0].text,answer:text}
        check(active===s)
        s.turns.push(turn)
        if(s.turns.length>12)s.turns.shift()
        return {turn:structuredClone(turn)}
      }
      case 'computer':return simulateComputer(plan)
      case 'image':return sendImage(imageMock(),plan)
      case 'video':{
        const request=videoMock()
        const job=await createVideo(request,plan)
        check(active===s)
        s.job={request,job}
        return {status:job.status}
      }
      case 'transcribe':case 'realtime':return sendVoice(voiceMock(),plan)
      case 'sam':return sendSam(samMock(),plan)
    }
  }
  async function handle(action,d={}){
    if(action==='museOpen'){
      fields(d,['simulation'])
      check(d.simulation===true)
      close()
      active={session:randomUUID(),turns:[],busy:false}
      return {session:active.session,simulation:true}
    }
    const s=active
    check(s && s.session===d.session)
    if(action==='museClose'){fields(d,['session']);close();return true}
    check(!s.busy)
    if(action==='museDiscard'){
      fields(d,['session','ref'])
      if(s.pending?.ref===d.ref)discard(s)
      return true
    }
    if(action==='musePreview'){
      discard(s)
      const plan=build(d,s),ref=randomUUID(),kind=d.kind
      const cost=quote(kind,plan)
      s.pending={plan,kind,ref,until:clock()+validity}
      s.timer=setTimeout(()=>discard(s),validity).unref()
      return structuredClone({simulation:true,ref,kind,path:plan.path,body:plan.body,cost})
    }
    s.busy=true
    try{
      if(action==='museCommit'){
        fields(d,['session','ref','confirmedContent','confirmedCost','usd','scope'])
        const item=s.pending
        check(item && d.ref===item.ref && d.confirmedContent===true && d.confirmedCost===true)
        discard(s) // Consume before any asynchronous work. A retry requires a new preview.
        check(clock()<item.until && d.usd===item.plan.usd && d.scope===quote(item.kind,item.plan).scope)
        const result=await simulate(s,item)
        check(s===active)
        return {simulation:true,kind:item.kind,...result}
      }
      fields(d,['session'])
      check(s.job && !s.pending)
      const {job,request}=s.job
      if(action==='musePoll'){
        const next=await pollVideo(request,job)
        check(s===active)
        s.job.job=next
        return {simulation:true,status:next.status}
      }
      check(action==='museDownload' && job.status==='completed')
      const result=await downloadVideo(request,job)
      check(s===active)
      s.job=null
      return {simulation:true,...result}
    }finally{s.busy=false}
  }
  return {close,async handle(...args){
    try{return await handle(...args)}catch{throw Error(invalid)}
  }}
}
