// Exécution volontaire uniquement. Deux rôles utilisent le MÊME modèle.
// Aucun fournisseur réseau, aucune modification du projet ni du catalogue.
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'

async function verify() {
  const started = Date.now()
  const abort = new AbortController()
  const timeout = setTimeout(()=>abort.abort(Error('Délai de cinq minutes atteint.')), 295000)
  const cancel = ()=>abort.abort(Error('Vérification interrompue.'))
  process.once('SIGINT', cancel)
  process.once('SIGTERM', cancel)
  process.env.OSCAR_CPU_ONLY = '1'
  const {hardware, startModel, stopModel} = await import('./engine.mjs')
  try {
    const {ask} = await import('./providers.mjs')
    const {run} = await import('./workflow.mjs')
    const {backend,models} = await hardware()
    if (backend !== 'llama-completion') throw Error('Installe llama-completion pour ce test hors ligne.')
    const selected = process.argv[2] ? models.find(m=>m.name===process.argv[2]) :
      models.filter(m=>/qwen3[-_]vl/i.test(m.name)).sort((a,b)=>a.size-b.size)[0]
    if (!selected) throw Error('Précise un modèle détecté, par exemple node verify-local.mjs "qwen3-vl:8b-instruct".')
    if (selected.fit === 'bad') throw Error('Mémoire estimée insuffisante pour ce modèle.')
    abort.signal.throwIfAborted()
    await startModel(selected.path)
    assert.equal(process.env.OSCAR_LLAMAPORT,undefined)
    console.log('Test hors ligne, deux rôles sur un seul modèle,',selected.name)
    const agents = ['auteur','controle'].map(id=>({id,name:id,model:selected.name,mode:'local'}))
    let result, count=0
    const outcome=await run({
      agents,brief:'Une seule tâche, livrer bonjour.txt contenant uniquement Bonjour Bruxelles !',
      notes:'',signal:abort.signal,
      ask:async request=>{
        count++
        return ask({...request,id:'oscar',mode:'local',model:selected.name})
      },
      emit:event=>{
        console.log(event.agent,'·',event.message)
        if(event.type==='result') result=event
      }
    })
    assert.equal(outcome.approved,true,'Contrôle incomplet')
    assert.equal(result.tasks.length,1)
    assert.notEqual(result.tasks[0].author,result.tasks[0].reviewer)
    assert.equal(result.files.length,1)
    assert.equal(result.files[0].path,'bonjour.txt')
    assert.equal(result.files[0].content.trim(),'Bonjour Bruxelles !')
    console.log('Vérifié en',count,'appels et',Math.round((Date.now()-started)/1000),'secondes. Aucun fichier exporté.')
  } finally {
    await stopModel()
    clearTimeout(timeout)
    process.off('SIGINT',cancel)
    process.off('SIGTERM',cancel)
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  verify().catch(error=>{console.error(error.message);process.exitCode=1})
}
