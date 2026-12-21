// Stateless chat. Only the host's in-memory transport is provided in Oscar.
// https://dev.meta.ai/docs/protocols/responses
// https://dev.meta.ai/docs/pricing-rate-limits (standard, uncached, 2026-12-20)
import {isDeepStrictEqual} from 'node:util'

const path='/v1/responses'
// US cents per million tokens, [input, output]. Local request size stays well
// below Ember 1.0's 200k-token threshold. No cached-prefix discounts assumed.
const prices=new Map([
  ['muse-wonder-1.0',[400,2000]],
  ['muse-spark-1.3',[125,425]],['muse-spark-1.2',[125,425]],['muse-spark-1.1',[125,425]],
  ['muse-ember-1.1',[7,35]],['muse-ember-1.0',[10,50]]
])
// Illustrative token assumptions for fictitious examples, not measured prices.
// https://dev.meta.ai/docs/api-reference/responses/schemas
// https://dev.meta.ai/docs/media-understanding
const samples=new Map([
  ['image',['input_image',1400]],['pdf',['input_file',2000]],
  ['audio',['input_audio',300]],['video',['input_video',3000]]
])
const invalid='Muse · message, modèle ou limite de réponse non valide.'
const failed='Muse · réponse indisponible ou incomplète. Aucun nouvel essai automatique.'
function check(ok){if(!ok)throw Error(invalid)}
function validText(s,max){
  return typeof s==='string' && s.length<=max && s.trim() && s.isWellFormed() &&
    !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s) &&
    !/-----BEGIN [^-]*PRIVATE KEY-----|\bBearer\s+\S+|\b[\w-]*(?:api[_-]?key|password|access[_-]?token|client[_-]?secret)["']?\s*[:=]\s*\S+/i.test(s)
}
function message(m){
  check(m && typeof m==='object' && !Array.isArray(m) && Object.keys(m).length===2 &&
    Object.hasOwn(m,'role') && Object.hasOwn(m,'content'))
  const {role,content}=m
  check(['user','assistant'].includes(role) && validText(content,role==='user'?8000:32768))
  return {role,content:[{type:role==='user'?'input_text':'output_text',text:content}]}
}

export function chatPlan(options){
  const {prompt,model,maxOutput,history=[],attachment='none'}=options
  // One web_search call can issue multiple separately billed queries. Never
  // delegate searches, code execution or tool calls in this preview.
  check(!options.webSearch && !options.web_search && !options.tools)
  check(prices.has(model) && Number.isInteger(maxOutput) && maxOutput>=64 && maxOutput<=4096)
  check(Array.isArray(history) && history.length<=24)
  const input=[...history,{role:'user',content:prompt}].map(message)
  // Only the current turn can reference a sample. No URL, file picker, upload
  // or user-supplied ID. A later selection replays just the two text messages.
  const textTokens=Math.ceil(Buffer.byteLength(JSON.stringify(input))/3)
  let mediaTokens=0
  if(attachment!=='none'){
    check(samples.has(attachment))
    const [type,tokens]=samples.get(attachment)
    mediaTokens=tokens
    input.at(-1).content.push({type,file_id:'file-oscar-fiction-'+attachment})
  }
  const body={model,input,max_output_tokens:maxOutput,store:false}
  check(Buffer.byteLength(JSON.stringify(body))<=65536)
  // Rough local heuristic only. No tokenizer request, no guaranteed price cap.
  const inputTokens=textTokens+mediaTokens
  const [inRate,outRate]=prices.get(model)
  const usd=(inRate*inputTokens+outRate*maxOutput)/100_000_000
  return {path,body,usd,inputTokens,maxOutput,attachment,mediaTokens}
}

async function parse(response,model){
  check(response.status===200 && !response.redirected && response.body &&
    /^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')))
  const parts=[]
  let bytes=0
  for await(const part of response.body){
    bytes+=part.byteLength
    check(bytes<=262144)
    parts.push(part)
  }
  const value=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(Buffer.concat(parts)))
  check(value?.status==='completed' && value.model===model && value.store===false && !value.error &&
    Array.isArray(value.output))
  const texts=[]
  for(const item of value.output){
    if(item.type==='reasoning')continue
    check(item.type==='message' && item.role==='assistant' && item.status==='completed' &&
      Array.isArray(item.content))
    for(const block of item.content){
      check(block.type==='output_text' && typeof block.text==='string')
      texts.push(block.text)
    }
  }
  const text=texts.join('\n')
  check(validText(text,32768))
  return {text}
}

export async function sendChat(request,plan){
  try{
    // Rebuild a fresh outbound object. Reject additions to a preview, including
    // undeclared tools, remote history IDs and changes to the price estimate.
    const {model,input,max_output_tokens:maxOutput}=plan.body
    const history=input.map(({role,content})=>({role,content:content[0].text}))
    const clean=chatPlan({model,maxOutput,prompt:history.pop().content,history,attachment:plan.attachment})
    check(plan.path===path && plan.usd===clean.usd && plan.inputTokens===clean.inputTokens &&
      plan.attachment===clean.attachment && plan.mediaTokens===clean.mediaTokens &&
      plan.maxOutput===maxOutput && isDeepStrictEqual(plan.body,clean.body))
    const response=await request('POST',path,clean.body)
    return await parse(response,model)
  }catch{throw Error(failed)}
}

export function chatMock(){
  return async(method,route,body)=>{
    check(method==='POST' && route===path && body.store===false && prices.has(body.model))
    const text=body.input.at(-1).content.length>1
      ? 'Simulation · Réponse fictive avec un exemple de pièce jointe. Aucun fichier analysé.'
      : body.input.length>1
      ? 'Simulation · Réponse fictive avec les messages sélectionnés.'
      : 'Simulation · Réponse fictive à ce seul message.'
    return Response.json({status:'completed',model:body.model,store:false,
      output:[{type:'message',role:'assistant',status:'completed',content:[{type:'output_text',text}]}]})
  }
}
