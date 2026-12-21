// Fixed examples for the offline UI only. There is no transport, subprocess,
// project context or credential source in this module.
import {randomUUID} from 'node:crypto'

export const gensparkActions=new Set(['gsPreview','gsCommit','gsDiscard'])
const lifetime=5*60_000
const examples={
  router:{
    studio:['Propose une accroche pour un studio de photographie nocturne.',
      'Quand la ville baisse la lumière, le studio ouvre les yeux.'],
    palette:['Propose trois couleurs pour une affiche de concert au crépuscule.',
      'Fond indigo #23244A, titre ivoire #FFF3D6 et date en corail #FF896E.']
  },
  gencode:{
    studio:['Propose une grille CSS adaptative pour un portfolio photo et un contrôle sur mobile.',
      {proposal:'.galerie { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 18rem), 1fr)); gap: 1rem; }',
        review:'À 320 px de largeur, vérifier que les photos restent sur une colonne sans défilement horizontal.'}],
    palette:['Propose trois variables CSS pour une affiche de concert et un contrôle de lisibilité.',
      {proposal:':root { --fond: #23244A; --titre: #FFF3D6; --date: #FF896E; }',
        review:'Mesurer le contraste de la date et du titre sur le fond indigo à la taille de lecture prévue.'}]
  }
}
function check(valid){
  if(!valid)throw Error('Genspark · simulation refusée. Vérifie l’aperçu et les deux confirmations.')
}
function fields(data,names){
  check(data && Object.getPrototypeOf(data)===Object.prototype &&
    Reflect.ownKeys(data).length===names.length && names.every(k=>Object.hasOwn(data,k)))
}

// Oscar fixture only. The CLI documents JSON output, but its event schema and
// access to tools have not been verified. This is not a live CLI parser.
export function readGenCodeExample(raw){
  check(typeof raw==='string' && Buffer.byteLength(raw)<=8192)
  let value
  try{value=JSON.parse(raw)}catch{check(false)}
  fields(value,['proposal','review'])
  for(const s of [value.proposal,value.review]){
    check(typeof s==='string' && s.trim() && s.isWellFormed() && Buffer.byteLength(s)<=2048 &&
      !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s))
  }
  return 'GenCode · Proposition fictive\n'+value.proposal+'\n\nContrôle suggéré · '+value.review+
    '\n\nAucun fichier modifié. Aucun test exécuté par GenCode.'
}

export function gensparkLab({clock=Date.now}={}){
  let pending,timer
  function close(){
    clearTimeout(timer)
    pending=undefined
  }
  async function handle(action,d){
    if(action==='gsPreview'){
      close()
      fields(d,['simulation','kind','sample'])
      const {kind,sample}=d
      check(d.simulation===true && ['router','gencode'].includes(kind) && ['studio','palette'].includes(sample))
      const [prompt,answer]=examples[kind][sample]
      const ref=randomUUID()
      const request=kind==='router'
        ? {method:'POST',path:'/api/v1/chat/completions',
          body:{model:'oscar-fictif',messages:[{role:'user',content:prompt}],max_tokens:512}}
        : {command:'gencode run --format json',prompt}
      // Only a canned response is held. Mutating a preview cannot change it.
      pending={ref,kind,answer,until:clock()+lifetime}
      timer=setTimeout(close,lifetime).unref()
      // Zero is the cost of the local demonstration. There is no live quote.
      return {ref,kind,prompt,request,usd:0,minimumCredits:kind==='router'?1:null,estimate:null}
    }
    if(action==='gsDiscard'){
      fields(d,['ref'])
      check(pending && d.ref===pending.ref)
      close()
      return true
    }
    check(action==='gsCommit')
    fields(d,['ref','confirmedContent','confirmedCost'])
    check(pending && d.ref===pending.ref && d.confirmedContent===true && d.confirmedCost===true)
    const item=pending
    close()
    check(clock()<item.until)
    const text=item.kind==='gencode'
      ? readGenCodeExample(JSON.stringify(item.answer))
      : 'Réponse fictive · '+item.answer
    return {text,usd:0}
  }
  return {handle,close}
}
