import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

const source=readFileSync(new URL('../public/genspark.js',import.meta.url),'utf8')
const inventory={supported:true,connected:false,embedded:true,cli:false,gsk:null,
  apps:[{name:'Genspark Super App',installed:true,running:true}]}
const preview={ref:'fixture',kind:'gencode',request:{command:'gencode run --format json',prompt:'<test>'},usd:0,estimate:null}
function screen(lang='fr',overrides={}){
  const replies={gsInspect:inventory,gsPreview:preview,gsCommit:{text:'<result>',usd:0},gsDiscard:true,...overrides}
  const events={},calls=[],dialog={open:false}
  let els={},html=''
  const ctx=createContext({
    dialog,document:{addEventListener:(name,fn)=>events[name]=fn},$:selector=>els[selector],
    btn:(action,title,i,c,v,attr)=>'<button data-do="'+action+'" '+(attr||'')+'>'+title+'</button>',
    icon:()=>'',L:(fr,en,nl)=>({fr,en,nl})[lang],
    e:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    modal:(title,body,footer)=>{
      html=title+body+footer
      dialog.open=true
      els={}
      for(const [,id] of html.matchAll(/id="(gs\w+)"/g))els['#'+id]={id,checked:false}
      if(html.includes('data-do="gsCommit"'))els['[data-do=gsCommit]']={disabled:true}
    },
    rpc:async(name,payload)=>{
      calls.push([name,structuredClone(payload)])
      const reply=replies[name]
      return typeof reply==='function'?reply():structuredClone(reply)
    }
  })
  runInContext(source,ctx)
  const {gsAct:act,gsClosed,gsCard:card}=runInContext('({gsAct,gsClosed,gsCard})',ctx)
  return {act,card,calls,html:()=>html,el:id=>els[id],
    close(){dialog.open=false;gsClosed()},
    set(id,patch){const target=Object.assign(els['#'+id],patch);events.change({target})}}
}

for(const [lang,reason,embedded,simulation] of [
  ['fr','modèle local','GenCode intégré · accès non vérifié','Simuler la connexion'],
  ['en','local model','Bundled GenCode · access unverified','Simulate connection'],
  ['nl','lokaal model','Ingebouwde GenCode · toegang niet geverifieerd','Verbinding simuleren']
])test('Genspark · '+lang+' · détection en un clic et validation séparée sans connexion',async()=>{
  const ui=screen(lang)
  const card=ui.card()
  assert.match(card,/gsDetect/)
  assert.match(card,/gsConnect" disabled/)
  assert.ok(card.includes(reason))
  assert.deepEqual(ui.calls,[])
  await Promise.all([ui.act('gsDetect'),ui.act('gsDetect')])
  await ui.act('gsConnect')
  assert.deepEqual(ui.calls,[['gsInspect',{localOnly:true}]])
  for(const value of [embedded,reason,'Genspark Super App','GenCode CLI','gsk'])assert.ok(ui.html().includes(value))
  assert.match(ui.html(),/gsConnect" disabled/)
  assert.doesNotMatch(ui.html(),/GenOffice|MCP|Slides|gsCommit/)
  assert.equal(ui.el('#gsKind').value,'gencode')
  await ui.act('gsPreview')
  assert.deepEqual(ui.calls.at(-1),['gsPreview',{simulation:true,kind:'gencode',sample:'studio'}])
  assert.ok(ui.html().includes(simulation))
  assert.match(ui.html(),/gsCommit" disabled/)
  assert.match(ui.html(),/0 USD/)
  assert.match(ui.html(),/&lt;test&gt;/)
  assert.doesNotMatch(ui.html(),/<test>|checked|fixture/)
  await ui.act('gsCommit')
  ui.set('gsContent',{checked:true})
  await ui.act('gsCommit')
  assert.equal(ui.el('[data-do=gsCommit]').disabled,true)
  assert.equal(ui.calls.length,2)
  ui.set('gsCost',{checked:true})
  assert.equal(ui.el('[data-do=gsCommit]').disabled,false)
  await Promise.all([ui.act('gsCommit'),ui.act('gsCommit')])
  assert.deepEqual(ui.calls.slice(2),[['gsCommit',{ref:'fixture',confirmedContent:true,confirmedCost:true}]])
  assert.match(ui.html(),/&lt;result&gt;/)
  assert.doesNotMatch(ui.html(),/<result>/)
})

test('Genspark · ouvrir et simuler Router sans lancer la détection',async()=>{
  const ui=screen('fr',{gsPreview:{...preview,kind:'router',request:{method:'POST'}}})
  await ui.act('gsOpen')
  ui.set('gsKind',{value:'router'})
  ui.set('gsSample',{value:'palette'})
  assert.match(ui.el('#gsDetail').textContent,/portefeuille API séparé/)
  assert.deepEqual(ui.calls,[])
  await ui.act('gsPreview')
  assert.match(ui.html(),/portefeuille API séparé/)
  await ui.act('gsBack')
  assert.equal(ui.el('#gsKind').value,'router')
  assert.equal(ui.el('#gsSample').value,'palette')
  assert.deepEqual(ui.calls,[['gsPreview',{simulation:true,kind:'router',sample:'palette'}],['gsDiscard',{ref:'fixture'}]])
})

test('Genspark · fermer pendant la détection ou l’aperçu ignore le résultat tardif',async()=>{
  for(const [name,action,reply] of [['gsInspect','gsDetect',inventory],['gsPreview','gsPreview',preview]]){
    const {promise,resolve}=Promise.withResolvers()
    const ui=screen('fr',{[name]:()=>promise})
    await ui.act('gsOpen')
    const pending=ui.act(action)
    ui.close()
    await ui.act('gsOpen')
    const before=ui.html()
    resolve(reply)
    await pending
    assert.equal(ui.html(),before)
    assert.deepEqual(ui.calls.map(c=>c[0]),name==='gsInspect'?[name]:[name,'gsDiscard'])
  }
})

test('Genspark · refus des aperçus payants ou substitués',async()=>{
  for(const patch of [{usd:1},{estimate:1},{kind:'router'}]){
    const ui=screen('fr',{gsPreview:{...preview,...patch}})
    await ui.act('gsOpen')
    await assert.rejects(ui.act('gsPreview'),/interrompue/)
    assert.doesNotMatch(ui.html(),/gsCommit/)
    assert.deepEqual(ui.calls.at(-1),['gsDiscard',{ref:'fixture'}])
  }
})
