import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'

const source=readFileSync(new URL('../public/brain-oauth.js',import.meta.url),'utf8')
const endpoint='https://memory.invalid/mcp'
const issuer='https://identity.invalid'
const scopes=['notes:read','notes:write']
const idle={enabled:true,endpoint,active:null}
const preview={ref:'fixture',issuer,endpoint,scopes,source:'metadata'}
const active={issuer,scopes,granted:['notes:read'],version:'2025-11-25',expiresAt:Date.now()+60000,
  tools:[{name:'read_demo',inputs:['required_field','optional_field'],required:['required_field'],outputs:['body']}]}

function screen(overrides={},lang='fr'){
  const replies={oauthStatus:idle,oauthDiscover:preview,oauthAuthorize:{...idle,active},oauthDisconnect:idle,...overrides}
  const calls=[],events={},dialog={open:false,close(){this.open=false}}
  let html='',els={}
  const ctx=createContext({
    dialog,document:{addEventListener:(name,fn)=>events[name]=fn},
    L:(fr,en,nl)=>({fr,en,nl})[lang],$:selector=>els[selector],
    btn:(action,title,i,c,v,attr)=>'<button data-do="'+action+'" '+(attr||'')+'>'+title+'</button>',
    e:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;'),
    modal:(title,body,footer)=>{
      html=title+body+footer
      dialog.open=true
      els={}
      if(html.includes('id="oauthConsent"')){
        els['#oauthConsent']={id:'oauthConsent',checked:false}
        els['[data-do=oauthAuthorize]']={disabled:true}
      }
    },
    rpc:async(name,payload)=>{
      calls.push([name,structuredClone(payload)])
      const reply=replies[name]
      return typeof reply==='function'?reply():structuredClone(reply)
    }
  })
  runInContext(source,ctx)
  const {oauthAct:act,oauthClosed}=runInContext('({oauthAct,oauthClosed})',ctx)
  return {act,calls,html:()=>html,close:()=>{dialog.close();oauthClosed()},
    consent(checked){
      const target=els['#oauthConsent']
      target.checked=checked
      events.change({target})
      assert.equal(els['[data-do=oauthAuthorize]'].disabled,!checked)
    }}
}

test('OAuth · aucun appel au chargement, état hors ligne sans autorisation possible',async()=>{
  const ui=screen({oauthStatus:{...idle,enabled:false}})
  assert.deepEqual(ui.calls,[])
  await ui.act('oauthOpen')
  assert.ok(ui.html().includes(endpoint))
  assert.match(ui.html(),/Hors ligne/)
  assert.match(ui.html(),/droits réels du serveur restent à vérifier/)
  assert.match(ui.html(),/aucun appel au serveur/)
  assert.doesNotMatch(ui.html(),/contacte le serveur/)
  assert.doesNotMatch(ui.html(),/oauthDiscover|oauthAuthorize|<input|href=/)
  for(const name of ['oauthDiscover','oauthAuthorize','oauthDisconnect','oauthClose'])await ui.act(name)
  assert.deepEqual(ui.calls,[['oauthStatus',{}]])
})

for(const [lang,alert,inventory] of [
  ['fr','tous les outils publiés','Inventaire seul'],
  ['en','all published tools','Inventory only'],
  ['nl','alle gepubliceerde tools','Alleen inventaris']
])test('OAuth · '+lang+' · aperçu distinct, consentement unique, inventaire et déconnexion locale',async()=>{
  const ui=screen({},lang)
  const twice=action=>Promise.all([ui.act(action),ui.act(action)])
  await twice('oauthOpen')
  await ui.act('oauthAuthorize')
  assert.deepEqual(ui.calls,[['oauthStatus',{}]])
  assert.doesNotMatch(ui.html(),/oauthAuthorize|oauthConsent/)
  await twice('oauthDiscover')
  for(const value of [...scopes,issuer,endpoint,alert])assert.ok(ui.html().includes(value))
  assert.match(ui.html(),/oauthAuthorize" disabled/)
  assert.doesNotMatch(ui.html(),/checked|fixture|read_demo/)
  await ui.act('oauthAuthorize')
  ui.consent(true)
  ui.consent(false)
  await ui.act('oauthAuthorize')
  assert.equal(ui.calls.length,2)
  ui.consent(true)
  await twice('oauthAuthorize')
  for(const value of [inventory,'read_demo','required_field','optional_field','body','2025-11-25','<details'])assert.ok(ui.html().includes(value))
  assert.equal(ui.html().split('notes:read').length-1,2)
  assert.equal(ui.html().split('notes:write').length-1,1)
  assert.doesNotMatch(ui.html(),/oauthAuthorize|oauthDiscover|oauthConsent/)
  await twice('oauthDisconnect')
  assert.match(ui.html(),/oauthDiscover/)
  ui.close()
  assert.deepEqual(ui.calls,[['oauthStatus',{}],['oauthDiscover',{confirmed:true}],
    ['oauthAuthorize',{ref:'fixture',confirmed:true}],['oauthDisconnect',{confirmed:true}]])
})

test('OAuth · droits inconnus et fermeture avant validation',async()=>{
  const ui=screen({oauthDiscover:{...preview,scopes:[],source:'default'}})
  await ui.act('oauthOpen')
  await ui.act('oauthDiscover')
  assert.match(ui.html(),/Droits par défaut inconnus/)
  ui.consent(true)
  await ui.act('oauthClose')
  ui.close()
  await ui.act('oauthAuthorize')
  assert.deepEqual(ui.calls.map(c=>c[0]),['oauthStatus','oauthDiscover','oauthCancel'])
})

for(const name of ['oauthDiscover','oauthAuthorize'])test('OAuth · fermer pendant '+name+' annule et ignore toute réponse tardive',async()=>{
  const {promise,resolve}=Promise.withResolvers()
  const ui=screen({[name]:()=>promise})
  await ui.act('oauthOpen')
  if(name==='oauthAuthorize'){
    await ui.act('oauthDiscover')
    ui.consent(true)
  }
  const task=ui.act(name)
  assert.doesNotMatch(ui.html(),/Inventaire seul|read_demo|oauthConsent/)
  ui.close()
  assert.deepEqual(ui.calls.at(-1),['oauthCancel',{}])
  await ui.act('oauthOpen')
  const before=ui.html()
  resolve(name==='oauthDiscover'?preview:{...idle,active})
  await task
  assert.equal(ui.html(),before)
})

test('OAuth · le serveur ne choisit aucun bouton et les champs sont échappés',async()=>{
  const ui=screen({oauthStatus:{...idle,active:{...active,granted:null,
    tools:[{name:'<script>',inputs:['<input>'],required:[],outputs:['<button>']}]}}})
  await ui.act('oauthOpen')
  assert.match(ui.html(),/Non précisés par le serveur/)
  for(const name of ['script','input','button'])assert.ok(ui.html().includes('&lt;'+name+'&gt;'))
  assert.doesNotMatch(ui.html(),/<script>|<input>|<button>/)
  ui.close()
  assert.deepEqual(ui.calls,[['oauthStatus',{}]])
})

test('OAuth · session non vérifiée, inventaire absent ou émetteur modifié, aucun détail sensible',async()=>{
  for(const reply of [idle,{...idle,active:{...active,tools:null}},
    {...idle,active:{...active,issuer:'https://other.invalid'}},()=>{throw Error('détail confidentiel')}]) {
    const ui=screen({oauthAuthorize:reply})
    await ui.act('oauthOpen')
    await ui.act('oauthDiscover')
    ui.consent(true)
    await ui.act('oauthAuthorize')
    assert.match(ui.html(),/role="alert"/)
    assert.doesNotMatch(ui.html(),/confidentiel|Inventaire seul|oauthDisconnect/)
    await ui.act('oauthAuthorize')
    assert.equal(ui.calls.filter(call=>call[0]==='oauthAuthorize').length,1)
  }
})
