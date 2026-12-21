import {appLink,linkActions} from './second-brain-link.mjs'
import {exampleProject} from './second-brain-example.mjs'
import {museActions,museLab} from './muse.mjs'
import {gensparkActions,gensparkLab} from './genspark.mjs'
import {inspectGenspark} from './genspark-local.mjs'
import {cliPresence} from './cli-presence.mjs'
import {cliActions,cliPreview} from './cli-preview.mjs'

// No account credentials or projects in the standalone demonstration.
// OAuth remains off even in the native build until attribution is verified.
export function experiments({standalone=false,sharedBrain,inspect=inspectGenspark,inventory=cliPresence}={}){
  const muse=museLab(),gs=gensparkLab(),cli=cliPreview(),example=exampleProject(standalone?undefined:sharedBrain),link=appLink()
  function handles(action,d){
    return standalone||museActions.has(action)||gensparkActions.has(action)||linkActions.has(action)||
      cliActions.has(action)||['gsInspect','cliInspect'].includes(action)||example.handles(action,d)
  }
  async function handle(action,d={}){
    if(museActions.has(action))return muse.handle(action,d)
    if(gensparkActions.has(action))return gs.handle(action,d)
    if(linkActions.has(action))return link.handle(action,d)
    if(cliActions.has(action))return cli.handle(action,d)
    if(action==='gsInspect')return inspect(d)
    if(action==='cliInspect'){
      if(!d||Object.getPrototypeOf(d)!==Object.prototype||!Object.hasOwn(d,'localOnly')||
         d.localOnly!==true||Reflect.ownKeys(d).length!==1)throw Error('Détection locale uniquement.')
      return inventory()
    }
    if(standalone||example.handles(action,d))return example.handle(action,d)
    throw Error('Action indisponible en simulation.')
  }
  return {handles,handle,close(){example.close();link.close();muse.close();gs.close();cli.close()}}
}
