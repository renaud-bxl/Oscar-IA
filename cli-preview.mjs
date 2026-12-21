// Display-only descriptions. No terminal, provider, account or project adapter.
// https://dev.meta.ai/docs/muse-code
// https://dev.meta.ai/docs/muse-code/auth
// https://www.genspark.ai/helpcenter/gencode
import {rehearseMuseSession,rehearseMuseRefusal} from './muse-session.mjs'
import {randomUUID} from 'node:crypto'

export const cliActions=new Set(['cliPrepare','cliSimulate','cliDiscard'])
const lifetime=5*60_000
const examples=new Map([
  ['muse',{
    login:'Au premier lancement de muse, Muse Code demande si le dossier est fiable, puis propose une connexion par navigateur ou par clé API. Aucune connexion ici. Options à confirmer selon la version.',
    command:'muse exec "<prompt>"',
    prompt:'Propose uniquement la fonction JavaScript carre(n) qui renvoie le carré de n. Sans fichiers ni outils.',
    answer:'function carre(n) { return n * n }'
  }],
  ['gencode',{
    login:'gencode login utilise une autorisation par appareil. Aucun appareil à associer ici. Le schéma JSON de cet exemple est fictif.',
    command:'gencode run --format json',
    prompt:'Propose uniquement la fonction JavaScript estPair(n) qui indique si un entier est pair. Sans fichiers ni outils.',
    answer:'function estPair(n) { return n % 2 === 0 }'
  }]
])

function check(ok){
  if(!ok)throw Error('Simulation CLI refusée. Vérifie l’aperçu et les deux confirmations.')
}
function fields(data,names){
  check(data && Object.getPrototypeOf(data)===Object.prototype && Reflect.ownKeys(data).length===names.length &&
    names.every(k=>Object.hasOwn(Object.getOwnPropertyDescriptor(data,k)??{},'value')))
}

// Only Oscar's two exact synthetic outputs are accepted. This is deliberately
// not a parser for a real CLI. The GenCode envelope is local to this demo.
function output(id){
  const example=examples.get(id)
  check(example)
  return id==='gencode'?JSON.stringify({demo:example.answer}):example.answer
}
export function readCliFixture(id,result){
  fields(result,['exitCode','stdout','stderr'])
  check(result.exitCode===0 && result.stderr==='' && result.stdout===output(id))
  const text=id==='gencode'?JSON.parse(result.stdout).demo:result.stdout
  return {text,connected:false}
}

export function cliPreview({clock=Date.now}={}){
  let pending,timer
  function close(){
    clearTimeout(timer)
    pending=undefined
  }
  async function handle(action,d){
    if(action==='cliPrepare'){
      close()
      fields(d,['id','simulation'])
      const {id,simulation}=d
      check(simulation===true && examples.has(id))
      const {login,command,prompt}=examples.get(id)
      const ref=randomUUID(),start=clock()
      check(Number.isSafeInteger(start))
      pending={ref,id,start}
      timer=setTimeout(close,lifetime).unref()
      // Zero applies only to the local demonstration, never to a live run.
      return {ref,id,login,command,prompt,usd:0}
    }
    if(action==='cliDiscard'){
      fields(d,['ref'])
      check(pending && d.ref===pending.ref)
      close()
      return true
    }
    check(action==='cliSimulate')
    fields(d,['ref','confirmedContent','confirmedCost'])
    check(pending && d.ref===pending.ref && d.confirmedContent===true && d.confirmedCost===true)
    const {id,start}=pending
    close()
    const now=clock()
    check(Number.isSafeInteger(now) && now>=start && now-start<lifetime)
    if(id==='muse')check(rehearseMuseSession()&&rehearseMuseRefusal())
    return readCliFixture(id,{exitCode:0,stdout:output(id),stderr:''})
  }
  return {handle,close}
}
