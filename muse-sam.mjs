// SAM is a separate Meta model. This adapter has only a fixture transport.
// https://dev.meta.ai/docs/sam/segmenting
// https://dev.meta.ai/docs/sam/reading-segmentation
// https://dev.meta.ai/docs/pricing-rate-limits
import {isDeepStrictEqual} from 'node:util'

const model='sam-3.1', path='/v1/responses'
const frames=24, billed=Math.max(50,frames)
const fail=()=>Error('SAM 3.1 · paramètres ou réponse de simulation non conformes.')
function check(ok){if(!ok)throw fail()}

export function samPlan({source,prompt}={}){
  check(source==='image'||source==='video')
  // Local demo limit. The only prompt is one short concept, never a media URL.
  check(typeof prompt==='string' && prompt.length<=80 && /\p{L}/u.test(prompt) &&
    /^[\p{L}\p{M}\p{N} ’'-]+$/u.test(prompt))
  const video=source==='video'
  const media=video ? {type:'input_video',video_url:'https://demo.invalid/clip-24.mp4'}
    : {type:'input_image',image_url:'https://demo.invalid/studio.png'}
  const content=[{type:'input_text',text:prompt.trim()},media]
  const body={model,input:[{type:'message',role:'user',content}],stream:false,store:false}
  return {path,body,usd:video?billed*0.20/1000:2.50/1000}
}

function rebuild(body){
  const content=body?.input?.[0]?.content
  const source=content?.[1]?.type==='input_video'?'video':'image'
  return samPlan({source,prompt:content?.[0]?.text})
}

// Check the small, non-streamed concept-prompt format of this simulator.
// Never decode a mask or forward any of the response text to the renderer.
function countObjects(text,video){
  check(typeof text==='string')
  if(text==='')return 0
  const objects=new Set()
  let last=-1
  const record=/(\d{1,9})<\|box;x1=(\d+);y1=(\d+);x2=(\d+);y2=(\d+);w=(\d+);h=(\d+)\|><\|mask;x=0;y=0;data=(\d+),(\d+),~[\x21-\x7b\x7d-\x7e]+\|>/y
  for(const line of text.trimEnd().split(/\r?\n/)){
    const marker=/^<(\d{1,2})f>/.exec(line)
    check(marker && Number(marker[1])>last && Number(marker[1])<(video?frames:1))
    last=Number(marker[1])
    const seen=new Set()
    let offset=marker[0].length
    do{
      record.lastIndex=offset
      const match=record.exec(line)
      check(match)
      const [id,x1,y1,x2,y2,w,h,mh,mw]=match.slice(1).map(Number)
      check(w<=16384 && h<=16384 && x1<=x2 && x2<w && y1<=y2 && y2<h &&
        mh>0 && mh<=h && mw>0 && mw<=w && !seen.has(id))
      seen.add(id)
      objects.add(id) // A tracked object on 24 frames still counts once.
      offset=record.lastIndex
      if(offset===line.length)break
      check(line[offset]===',' && offset+1<line.length)
      offset++
    }while(offset<line.length)
  }
  return objects.size
}

export async function sendSam(request,plan){
  let response
  try{
    const expected=rebuild(plan?.body)
    check(isDeepStrictEqual(plan,expected))
    const video=expected.body.input[0].content[1].type==='input_video'
    response=await request('POST',path,expected.body)
    check(response.status===200 && !response.redirected && !response.url &&
      /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')))
    const limit=256*1024, length=response.headers.get('content-length')
    check(length===null || (/^\d+$/.test(length) && Number(length)<=limit))
    const chunks=[]
    let size=0
    for await(const part of response.body){
      check(part instanceof Uint8Array && part.byteLength && size+part.byteLength<=limit)
      chunks.push(part)
      size+=part.byteLength
    }
    check(length===null || Number(length)===size)
    const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))
    check(result.object==='response' && result.model===model && result.status==='completed' &&
      !result.error && Array.isArray(result.output) && result.output.length===1)
    if(video)check(result.usage?.video_frames_processed===billed)
    const item=result.output[0]
    check(item.type==='message' && item.role==='assistant' && Array.isArray(item.content) &&
      item.content.length===1 && item.content[0].type==='output_text')
    return {count:countObjects(item.content[0].text,video)}
  }catch{
    if(response instanceof Response && response.body && !response.body.locked)await response.body.cancel().catch(()=>{})
    throw fail()
  }
}

export function samMock(){
  return async(method,url,body)=>{
    check(method==='POST' && url===path && isDeepStrictEqual(body,rebuild(body).body))
    const video=body.input[0].content[1].type==='input_video'
    // Sparse IDs and a placeholder mask token. No generated or decoded raster.
    const object=(id,x)=>id+'<|box;x1='+x+';y1=5;x2='+(x+3)+';y2=8;w=64;h=48|><|mask;x=0;y=0;data=4,4,~!!!!!|>'
    const text=Array.from({length:video?frames:1},(_,n)=>'<'+n+'f>'+object(0,n)+','+object(3,n+30)).join('\n')
    const output=[{type:'message',role:'assistant',content:[{type:'output_text',text}]}]
    return Response.json({object:'response',model,status:'completed',output,
      usage:video?{video_frames_processed:billed}:{}})
  }
}
