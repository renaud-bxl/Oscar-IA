import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {cliPreview} from '../cli-preview.mjs'

// Renderer + offline preview service only. No detector, OS bridge or runtime.
const script=readFileSync(new URL('../public/cli.js',import.meta.url),'utf8')
const inventory={platform:'darwin',gencode:{found:true,signature:'unknown',wrapper:false},
  muse:{found:true,signature:'failed',wrapper:false},museApp:true,embedded:{found:true,signature:'valid'}}
async function screen(t,lang='fr',modify=(_key,result)=>result){
  const service=cliPreview(),calls=[],events={},dialog={open:false}
  t.after(service.close)
  let html='',els={}
  const c=createContext({dialog,document:{addEventListener:(key,handler)=>events[key]=handler},
    btn:(action,title,i,c,v='',attr='')=>'<button data-do="'+action+'" data-val="'+v+'" '+attr+'>'+title+'</button>',
    icon:()=>'',L:(fr,en,nl)=>({fr,en,nl})[lang],$:q=>els[q],
    e:s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    modal:(title,body,foot)=>{
      html=title+body+foot
      dialog.open=true
      els={}
      if(html.includes('id="cliContent"')){
        for(const id of ['cliContent','cliCost'])els['#'+id]={id,checked:false}
        els['[data-do=cliSimulate]']={disabled:/data-do="cliSimulate"[^>]* disabled/.test(html)}
      }
    },
    rpc:async(key,payload)=>{
      const d=structuredClone(payload)
      calls.push({key,d})
      return modify(key,key==='cliInspect'?structuredClone(inventory):await service.handle(key,d))
    }
  })
  runInContext(script,c)
  const {cliAct:act,cliClosed:close}=runInContext('({cliAct,cliClosed})',c)
  assert.equal(calls.length,0)
  await act('cliOpen')
  assert.equal(calls.length,0)
  const disabled=()=>els['[data-do=cliSimulate]'].disabled
  function tick(id,checked=true){
    const target=els['#cli'+id]
    target.checked=checked
    events.change({target})
    return disabled()
  }
  return {act,close,html:()=>html,calls,tick,disabled}
}

for(const lang of ['fr','en','nl']){
  test('CLI · '+lang+' · inspection sur demande et aucune connexion réelle',async t=>{
    const {act,calls,html}=await screen(t,lang)
    assert.match(html(),/GenCode CLI/)
    assert.match(html(),/Muse Code/)
    assert.match(html(),/muse serve/)
    assert.match(html(),/propre compte|own account|eigen account/)
    await act('cliConnect','muse')
    await act('cliPrepare','other')
    assert.equal(calls.length,0)
    await act('cliInspect')
    assert.deepEqual(calls,[{key:'cliInspect',d:{localOnly:true}}])
    assert.match(html(),/Intégré à Genspark|Bundled with Genspark|Ingebouwd in Genspark/)
    assert.match(html(),/Signature inconnue|Unknown signature|Onbekende handtekening/)
    assert.match(html(),/Échec du contrôle de signature|Signature check failed|Handtekeningcontrole mislukt/)
    assert.match(html(),/Signature valide|Valid signature|Geldige handtekening/)
    assert.equal(html().match(/data-do="cliConnect"[^>]* disabled/g).length,2)
    assert.doesNotMatch(html(),/<input|<textarea|<iframe|<script/)
  })
}

for(const id of ['gencode','muse']){
  test('CLI · '+id+' · double consentement, coût fictif et simulation unique',async t=>{
    const {act,calls,tick,disabled,html}=await screen(t)
    await act('cliPrepare',id)
    assert.deepEqual(calls,[{key:'cliPrepare',d:{id,simulation:true}}])
    assert.match(html(),/0 USD/)
    assert.match(html(),/Coût réel inconnu/)
    assert.match(html(),/compte facturé/)
    assert.match(html(),/Dossier fictif/)
    assert.match(html(),id==='muse'?/muse exec.*&lt;prompt&gt;/:/gencode run/)
    assert.doesNotMatch(html(),/ checked|type="password"/)
    assert.equal(disabled(),true)
    await act('cliSimulate')
    assert.equal(tick('Content'),true)
    await act('cliSimulate')
    tick('Content',false)
    assert.equal(tick('Cost'),true)
    await act('cliSimulate')
    await act('cliInspect')
    assert.equal(calls.length,1)
    assert.equal(tick('Content'),false)
    await Promise.all([act('cliSimulate'),act('cliSimulate')])
    await act('cliSimulate')
    assert.equal(calls.length,2)
    const {key,d}=calls.at(-1)
    assert.equal(key,'cliSimulate')
    assert.ok(d.ref)
    assert.deepEqual(d,{ref:d.ref,confirmedContent:true,confirmedCost:true})
    assert.match(html(),id==='muse'?/function carre/:/function estPair/)
  })
}

test('CLI · une app installée ou un lanceur seul ne suffit jamais',async t=>{
  const {act,html}=await screen(t,'fr',(key,result)=>key==='cliInspect'?
    {...result,gencode:{found:true,wrapper:true,signature:'unknown'},muse:{found:false}}:result)
  await act('cliInspect')
  assert.match(html(),/Lanceur seul · bloqué/)
  assert.match(html(),/commande autonome est requise/)
  assert.equal(html().match(/data-do="cliConnect"[^>]* disabled/g).length,2)
})

test('CLI · retour, fermeture et résultat tardif invalident un aperçu',async t=>{
  const {act,close,calls}=await screen(t)
  for(const id of ['muse','gencode']){
    await act('cliPrepare',id)
    if(id==='muse')await act('cliBack')
    else close()
    assert.equal(calls.at(-1).key,'cliDiscard')
  }
  const late=await screen(t)
  const pending=late.act('cliPrepare','muse')
  late.close()
  await pending
  assert.equal(late.calls.at(-1).key,'cliDiscard')
  assert.doesNotMatch(late.html(),/cliSimulate/)
})

test('CLI · données échappées, montant inattendu refusé',async t=>{
  const fake=await screen(t,'fr',(key,result)=>key==='cliPrepare'?{...result,prompt:'<script>test</script>'}:result)
  await fake.act('cliPrepare','muse')
  assert.match(fake.html(),/&lt;script&gt;/)
  assert.doesNotMatch(fake.html(),/<script>/)
  fake.close()
  const wrong=await screen(t,'fr',(key,result)=>key==='cliPrepare'?{...result,usd:1}:result)
  await wrong.act('cliPrepare','muse')
  assert.equal(wrong.calls.at(-1).key,'cliDiscard')
  assert.match(wrong.html(),/role="alert"/)
  assert.doesNotMatch(wrong.html(),/cliSimulate/)
})
