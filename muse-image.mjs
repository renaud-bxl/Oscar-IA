// Offline request adapter. Consent and the lifetime of a preview belong to the
// host. This module has no network client, credential source or file access.
// https://dev.meta.ai/docs/muse-image
// https://dev.meta.ai/docs/api-reference/images/schemas
// https://dev.meta.ai/docs/pricing-rate-limits
import {isDeepStrictEqual} from 'node:util'

const generate='/v1/images/generations', edit='/v1/images/edits'
const reference='file-oscar-demo'
const invalid=()=>Error('Muse Image · paramètres non valides.')
const failed=()=>Error('Muse Image · réponse indisponible ou incompatible.')
const image1='muse-image-1.0', image2='muse-image-2.0'
const fields=new Set(['model','prompt','source','size','n'])
const maxBytes=32*1024*1024 // Local budget for the entire simulated response.

function validSize(size){
  if(size==='auto')return true
  if(typeof size!=='string' || !/^[1-9]\d{0,3}x[1-9]\d{0,3}$/.test(size))return false
  const [w,h]=size.split('x').map(Number)
  // Image 2 rounds each dimension up for the pixel budget only. Image 1
  // uses the ratio, so Oscar offers the same framing choices for both.
  const pixels=Math.ceil(w/16)*Math.ceil(h/16)*256
  return Math.max(w,h)<=4*Math.min(w,h) && pixels>=262144 && pixels<=4608000
}

export function imagePlan(options){
  if(!options || Object.getPrototypeOf(options)!==Object.prototype ||
    Object.keys(options).some(key=>!fields.has(key)))throw invalid()
  const {prompt,model=image2,size='auto',n=1,source='none'}=options
  if(![image1,image2].includes(model) || !['none','edit'].includes(source) ||
    !Number.isInteger(n) || n<1 || n>10 || !validSize(size))throw invalid()
  // 4,000 characters is Oscar's local limit.
  if(typeof prompt!=='string' || !prompt.trim() || prompt.length>4000 || !prompt.isWellFormed() ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(prompt))throw invalid()
  const tags=prompt.match(/@Image\d+/g)||[]
  if(tags.length && (source!=='edit' || model!==image2 || tags.length>10 ||
    tags.some(tag=>tag!=='@Image1')))throw invalid()
  const body={model,prompt,size,n,output_format:'webp',response_format:'b64_json'}
  if(source==='edit')body.images=[{file_id:reference}]
  if(model===image1){
    // Image 1 otherwise enables generation tools by default.
    body.tool_enablement={enable_image_search:false,enable_web_search:false,enable_shell:false}
  }
  return {path:source==='edit'?edit:generate,body,usd:n/100}
}

function validWebpEnvelope(item){
  if(!item || 'url' in item || typeof item.b64_json!=='string')return false
  const bytes=Buffer.from(item.b64_json,'base64')
  return bytes.length>=20 && bytes.toString('base64')===item.b64_json &&
    bytes.toString('latin1',0,4)==='RIFF' && bytes.readUInt32LE(4)===bytes.length-8 &&
    bytes.toString('latin1',8,12)==='WEBP' && ['VP8 ','VP8L','VP8X'].includes(bytes.toString('latin1',12,16))
}

export async function sendImage(request,plan){
  try{
    const {prompt,model,size,n}=plan.body
    const expected=imagePlan({prompt,model,size,n,source:plan.path===edit?'edit':'none'})
    if(!isDeepStrictEqual(plan,expected))throw invalid()
    // Send only the reconstructed fields. No automatic retry of a billable POST.
    const response=await request('POST',expected.path,expected.body)
    if(response.status!==200 || response.redirected ||
      !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')) ||
      Number(response.headers.get('content-length'))>maxBytes)throw failed()
    let length=0
    const chunks=[]
    for await(const part of response.body){
      length+=part.byteLength
      if(length>maxBytes)throw failed()
      chunks.push(part)
    }
    const result=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(chunks)))
    if(result.error || !Array.isArray(result.data) || !result.data.length || result.data.length>n ||
      (result.output_format!==undefined && result.output_format!=='webp') ||
      !result.data.every(validWebpEnvelope))throw failed()
    return {count:result.data.length}
  }catch{throw failed()}
}

export function imageMock(){
  return async(method,path,body)=>{
    if(method!=='POST' || ![generate,edit].includes(path) ||
      !Number.isInteger(body.n) || body.n<1 || body.n>10)throw invalid()
    // Empty WebP envelope for checking the transport only. No pixel data.
    const envelope=Buffer.alloc(20)
    envelope.write('RIFF',0)
    envelope.writeUInt32LE(12,4)
    envelope.write('WEBPVP8 ',8)
    return Response.json({output_format:'webp',data:Array.from({length:body.n},
      ()=>({b64_json:envelope.toString('base64')}))})
  }
}
