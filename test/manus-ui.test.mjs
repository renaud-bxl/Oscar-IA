import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

const src=readFileSync(new URL('../public/manus.js',import.meta.url),'utf8')
function screen(){
  let html='',els={}
  const events={},dialog={open:false}
  // Aucun accès à un compte, transport, stockage, minuteur ou passerelle système.
  const context=createContext({dialog,document:{addEventListener:(name,fn)=>events[name]=fn},
    icon:()=>'',e:s=>s,$:q=>els[q],
    btn:(action,title,i,c,v,attr='')=>'<button data-do="'+action+'" '+attr+'>'+title+'</button>',
    modal:(title,body,foot)=>{
      html=title+body+foot
      dialog.open=true
      els={}
      if(html.includes('id="manusContent"')){
        for(const id of ['manusContent','manusCost'])els['#'+id]={id,checked:false}
        els['[data-do=manusCreate]']={disabled:/data-do="manusCreate" disabled/.test(html)}
      }
    }})
  runInContext(src,context)
  const {manusAct:act,manusClosed:close,manusCard:card}=runInContext('({manusAct,manusClosed,manusCard})',context)
  function tick(key,checked=true){
    const target=els['#manus'+key]
    target.checked=checked
    events.change({target})
    return els['[data-do=manusCreate]'].disabled
  }
  return {act,close,card,tick,dialog,html:()=>html}
}

test('Manus · exemple fixe, aucune consigne libre ni référence externe',()=>{
  const {card,act,html}=screen()
  assert.match(card(),/manusOpen/)
  assert.equal(html(),'')
  act('manusOpen','contenu externe')
  assert.match(html(),/Connexion réelle bloquée/)
  assert.match(html(),/0 USD/)
  assert.match(html(),/crédits Manus est inconnue/)
  assert.match(html(),/manusCreate" disabled/)
  assert.doesNotMatch(html(),/contenu externe|textarea|https?:|task.detail/)
  const body=JSON.parse(html().match(/POST \/v2\/task\.create\n([^<]+)/)[1])
  assert.deepEqual(body,{message:{content:[{type:'text',text:'Propose trois plans pour filmer une maquette de phare en papier, du crépuscule à la nuit.',visibility:'visible'}]}})
})

test('Manus · contenu et coût obligatoires, résultat uniquement sur demande',()=>{
  const {act,html,tick}=screen()
  act('manusOpen')
  const preview=html()
  act('manusCheck')
  act('manusCreate')
  assert.equal(tick('Content'),true)
  act('manusCreate')
  assert.equal(tick('Cost'),false)
  assert.equal(tick('Content',false),true)
  act('manusCreate')
  assert.equal(html(),preview)
  assert.equal(tick('Content'),false)
  act('manusCreate')
  assert.match(html(),/Tâche fictive créée/)
  assert.match(html(),/task.listMessages\?task_id=demo-phare/)
  assert.match(html(),/task.detail\?task_id=demo-phare/)
  assert.doesNotMatch(html(),/Travelling/)
  act('manusCheck')
  assert.match(html(),/Travelling/)
  const result=html()
  act('manusCreate')
  act('manusCheck')
  assert.equal(html(),result)
})

test('Manus · fermer annule les deux étapes et réinitialise les validations',()=>{
  const {act,close,html,tick,dialog}=screen()
  act('manusOpen')
  const preview=html()
  tick('Content')
  tick('Cost')
  dialog.open=false
  act('manusCreate')
  dialog.open=true
  close()
  act('manusCreate')
  assert.equal(html(),preview)
  act('manusOpen')
  act('manusCreate')
  assert.equal(html(),preview)
  tick('Content')
  tick('Cost')
  act('manusCreate')
  close()
  act('manusCheck')
  assert.doesNotMatch(html(),/Travelling/)
})
