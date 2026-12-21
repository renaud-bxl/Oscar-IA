// Local Muse Video 2 contract. No network client, credentials, file access or timers.
// https://dev.meta.ai/docs/muse-video   https://dev.meta.ai/docs/pricing-rate-limits
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'

const root='/v1/videos', model='muse-video-2.0'
const sizes=new Map([
  ['16:9','1280x720'],['9:16','720x1280'],['4:3','960x720'],
  ['3:4','720x960'],['1:1','720x720'],['21:9','1680x720']
])
const fail=()=>Error('Muse Video 2 · simulation interrompue, paramètres ou réponse non conformes.')
function check(ok){if(!ok)throw fail()}
const validId=id=>typeof id==='string' && /^video_demo_[a-f0-9]{32}$/.test(id)
const running=status=>status==='queued'||status==='in_progress'
const fields=new Set(['prompt','ratio','duration','source'])

export function videoPlan(options){
  check(options && Object.getPrototypeOf(options)===Object.prototype &&
    Object.keys(options).every(key=>fields.has(key)))
  const {prompt,ratio,duration,source='none'}=options
  check(typeof prompt==='string' && prompt.trim() && prompt.length<=4000 && prompt.isWellFormed() &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(prompt))
  check(sizes.has(ratio) && Number.isInteger(duration) && duration>=4 && duration<=30)
  check(['none','edit','continue'].includes(source))
  // The simulator supplies only one synthetic clip, at the selected size, 24 fps.
  for(const [tag] of prompt.matchAll(/@(?:Image|Video|Audio)\d+/g))check(source==='edit' && tag==='@Video1')
  const body={model,prompt,ratio,duration,resolution:'720p'}
  const inputSeconds=source==='none'?0:6
  const clip={video_id:'video_demo_source'}
  if(source==='edit')body.reference_videos=[clip]
  if(source==='continue')body.previous_video=clip
  return {path:root,body,usd:(duration+inputSeconds)*8/100,inputSeconds}
}

function rebuild(body){
  const source=body?.reference_videos?'edit':body?.previous_video?'continue':'none'
  return videoPlan({prompt:body?.prompt,duration:body?.duration,ratio:body?.ratio,source})
}

// Keep only the JSON or the MP4 signature. The mock never returns playable footage.
async function receive(request,method,path,body,mp4=false){
  let response
  try{
    response=await request(method,path,body)
    check(response instanceof Response && response.status===200 && !response.redirected && !response.url)
    const mime=response.headers.get('content-type')?.split(';')[0].trim().toLowerCase()
    check(mime===(mp4?'video/mp4':'application/json'))
    const limit=mp4?16*1024*1024:65536
    const length=response.headers.get('content-length')
    check(length===null || (/^\d+$/.test(length) && Number(length)<=limit))
    const chunks=[]
    let bytes=0
    for await(const part of response.body){
      check(part instanceof Uint8Array && part.byteLength>0 && bytes+part.byteLength<=limit)
      if(!mp4 || bytes<16)chunks.push(Buffer.from(mp4?part.subarray(0,16-bytes):part))
      bytes+=part.byteLength
    }
    check(length===null || Number(length)===bytes)
    const data=Buffer.concat(chunks)
    if(!mp4)return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(data))
    check(bytes>=16 && data.readUInt32BE(0)>=16 && data.readUInt32BE(0)<=bytes &&
      data.toString('latin1',4,8)==='ftyp' && ['isom','mp41','mp42'].includes(data.toString('latin1',8,12)))
    return {bytes}
  }catch{
    if(response instanceof Response && response.body && !response.body.locked)await response.body.cancel().catch(()=>{})
    throw fail() // Never surface remote diagnostics, prompts or headers.
  }
}

function jobView(record){
  check(validId(record?.id) && record.model===model && record.object==='video' &&
    (running(record.status)||record.status==='completed'||record.status==='failed'))
  return {id:record.id,status:record.status}
}

export async function createVideo(request,plan){
  const expected=rebuild(plan?.body)
  check(isDeepStrictEqual(plan,expected))
  const {body}=expected
  const created=await receive(request,'POST',root,body)
  const job=jobView(created)
  check(created.seconds===String(body.duration) && created.size===sizes.get(body.ratio))
  return job
}

export async function pollVideo(request,job){
  check(validId(job?.id) && running(job.status))
  const {id,status}=job
  const result=jobView(await receive(request,'GET',root+'/'+id))
  check(result.id===id && !(status==='in_progress' && result.status==='queued'))
  return result
}

export async function downloadVideo(request,job){
  check(validId(job?.id) && job.status==='completed')
  return receive(request,'GET',root+'/'+job.id+'/content',undefined,true)
}

export function videoMock(){
  const jobs=new Map()
  return async(method,path,body)=>{
    if(method==='POST' && path===root){
      check(isDeepStrictEqual(body,rebuild(body).body))
      const id='video_demo_'+randomUUID().replaceAll('-','')
      const job={id,object:'video',model,status:'queued',seconds:String(body.duration),size:sizes.get(body.ratio)}
      if(jobs.size>=32)jobs.delete(jobs.keys().next().value)
      jobs.set(root+'/'+id,job)
      return Response.json(job)
    }
    check(method==='GET' && body===undefined)
    if(jobs.has(path)){
      const job=jobs.get(path)
      job.status=job.status==='queued'?'in_progress':'completed'
      return Response.json(job)
    }
    check(path.endsWith('/content') && jobs.get(path.slice(0,-8))?.status==='completed')
    // Synthetic ISO BMFF file type box only. No generated media or user input.
    const signature=Buffer.from('000000146674797069736f6d0000020069736f6d','hex')
    return new Response(signature,{headers:{'Content-Type':'video/mp4'}})
  }
}
