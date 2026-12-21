import {brainActions,secondBrain} from './second-brain.mjs'

// A reserved, memory-only project. No path, preferences, registry, vault,
// provider probes, OAuth or actual AI calls in the dedicated demo launcher.
export function exampleProject(brain=secondBrain({simulateBatch:true})){
  const example={
    id:'sb-example',demo:true,name:'Studio · Exemple fictif',brief:'Préparer le générique d’un film de studio.',
    team:[{id:'studio',mode:'demo',model:'Simulation'},{id:'revue',mode:'demo',model:'Simulation'}],
    sessions:[{date:'2026-12-01',brief:'Proposer un carton de fin.',status:'approved',
      summary:'Titre court et lisible sur fond indigo.',
      tasks:[{title:'Carton de fin',author:'studio',reviewer:'revue',status:'approved'}],
      events:[{type:'task',agent:'revue',message:'Validation de « Carton de fin ». Conserver le contraste ivoire sur indigo.'}],
      files:[{path:'carton.txt',content:'Le studio de nuit — Fin'}]}],
    notes:[{id:'palette',title:'Palette',body:'Indigo, ivoire et corail.',shared:false},
      {id:'titre',title:'Titre du film',body:'Le studio de nuit',shared:true}]
  }
  function handles(action,d){return action==='sbExample'||(brainActions.has(action)&&d?.id===example.id)}
  async function handle(action,d={}){
    if(action==='init')return {simulation:true,settings:{lang:'fr',done:true},projects:[],live:null,example:structuredClone(example)}
    if(action==='providers')return []
    if(action==='hardware')return {models:[]}
    if(action==='sbExample')return structuredClone(example)
    if(handles(action,d))return brain.handle(action,d,example,()=>example)
    throw Error('Action indisponible dans cet essai.')
  }
  return {handles,handle,close:brain.disconnect}
}
