// A protocol illustration only. No driver, capture, generic action output,
// execution callback or link to Oscar's accessibility-based Pilot.
// https://dev.meta.ai/docs/computer-use
import {isDeepStrictEqual as same} from 'node:util'

const marker='[Illustration fictive 640 × 360 · aucun pixel envoyé]'
const model='muse-wonder-1.0'
const fail=()=>Error('Muse Wonder · démonstration bloquée.')
export function computerPlan(){
  // Illustrative input, including a notional screenshot. No token counter.
  const inputTokens=1000,maxOutput=512
  const body={model,store:false,max_output_tokens:maxOutput,tools:[{type:'computer'}],
    input:[{role:'user',content:[
      {type:'input_text',text:'Sur la maquette fictive, repère le bouton Aperçu.'},
      {type:'input_image',image_url:marker}
    ]}]}
  return {path:'/v1/responses',body,usd:(inputTokens*4+maxOutput*20)/1_000_000,inputTokens,maxOutput}
}
export function describeProposal(output){
  // This fixture represents exactly one approved-for-display location. Never
  // forward coordinates, keys, text, safety acknowledgements or an action list.
  if(!Array.isArray(output)||output.length!==1)throw fail()
  const item=output[0]
  if(!same(item,{type:'computer_call',id:'cc_demo',call_id:'call_demo',status:'completed',
    actions:[{type:'click',button:'left',x:320,y:180}],pending_safety_checks:[]}))throw fail()
  return {proposal:'preview-only',executed:false}
}
export function simulateComputer(plan){
  if(!same(plan,computerPlan()))throw fail()
  return describeProposal([{type:'computer_call',id:'cc_demo',call_id:'call_demo',status:'completed',
    pending_safety_checks:[],actions:[{type:'click',button:'left',x:320,y:180}]}])
}
