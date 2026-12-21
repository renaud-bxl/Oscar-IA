'use strict'

// Optional, host-controlled inventory. No project, key or RPC on page load.
const {oauthAct,oauthClosed}=(()=>{
  let panel=null
  const title=()=>L('Avancé · MCP / OAuth','Advanced · MCP / OAuth','Geavanceerd · MCP / OAuth')
  const show=(body,buttons='')=>modal(title(),'<div class="sbBody" translate="no">'+body+'</div>',
    btn('oauthClose',L('Fermer','Close','Sluiten'),'','quiet')+buttons,'sbDialog')
  const wait=label=>show('<p role="status">'+label+'</p>')
  const text=value=>'<bdi dir="ltr">'+e(value)+'</bdi>'
  const list=values=>values.length?values.map(text).join(' · '):'—'
  const field=(label,value)=>'<div class="sbDest"><small>'+label+'</small>'+value+'</div>'
  const target=(endpoint,issuer)=>field(L('Serveur MCP de Second Brain','Second Brain MCP server','MCP-server van Second Brain'),text(endpoint))+
    (issuer?field(L('Émetteur OAuth','OAuth issuer','OAuth-uitgever'),text(issuer)):'')
  const requested=scopes=>field(L('Droits demandés','Requested scopes','Gevraagde rechten'),
    scopes.length?list(scopes):L('Droits par défaut inconnus.','Default permissions are unknown.','Standaardrechten zijn onbekend.'))
  const warning=()=>'<div class="sbWarn">'+L(
    'OAuth peut donner accès à tous les outils publiés, y compris la lecture, la modification, la suppression, les agents et les fonctions. Aucune restriction par outil ou par assistant n’est garantie.',
    'OAuth may grant access to all published tools, including reading, editing, deletion, agents and functions. Per-tool and per-assistant restrictions are not guaranteed.',
    'OAuth kan toegang geven tot alle gepubliceerde tools, inclusief lezen, wijzigen, verwijderen, agenten en functies. Beperkingen per tool of assistent zijn niet gegarandeerd.')+'</div>'
  const scopeList=values=>Array.isArray(values)&&values.every(v=>typeof v==='string'&&v.length>0)
  const pending=x=>['discovering','preview','authorizing'].includes(x?.step)
  function oauthClosed(){
    const previous=panel
    panel=null
    if(pending(previous))rpc('oauthCancel',{}).catch(()=>{})
  }
  function status(x,s){
    x.endpoint=s.endpoint
    const a=s.active
    if(!a){
      if(s.enabled!==true){
        x.step='offline'
        return show('<div class="sbOffline">'+L('Hors ligne · MCP et OAuth désactivés','Offline · MCP and OAuth disabled','Offline · MCP en OAuth uitgeschakeld')+'</div>'+
          '<p>'+L('Les outils et les droits réels du serveur restent à vérifier. Aucun navigateur ouvert, aucun appel au serveur.',
            'Server tools and actual permissions still require review. No browser opened or server contacted.',
            'De tools en werkelijke rechten van de server moeten nog worden gecontroleerd. Geen browser geopend of server gecontacteerd.')+'</p>'+
          target(s.endpoint)+'<small>'+L('La connexion par clé Oscar est indépendante. Elle ne donne aucun accès MCP.',
            'The separate Oscar key connection grants no MCP access.','De aparte Oscar-sleutel geeft geen MCP-toegang.')+'</small>')
      }
      x.step='ready'
      return show(target(s.endpoint)+'<p>'+L(
        'Chaque personne choisit son compte dans le navigateur système. Aucune clé à saisir. La vérification contacte le serveur pour obtenir ses métadonnées publiques, sans envoyer de données du projet.',
        'Each person chooses their own account in the system browser. No key required. Verification contacts the server for public metadata without sending project data.',
        'Iedereen kiest een eigen account in de systeembrowser. Geen sleutel nodig. De controle vraagt openbare metadata op bij de server zonder projectgegevens te versturen.')+'</p>',
        btn('oauthDiscover',L('Vérifier les métadonnées','Check metadata','Metadata controleren'),'','primary'))
    }
    if(!Array.isArray(a.tools)||!a.version||!a.issuer||!scopeList(a.scopes)||!Number.isFinite(a.expiresAt))throw Error()
    const granted=scopeList(a.granted)?list(a.granted):L('Non précisés par le serveur.','Not specified by the server.','Niet opgegeven door de server.')
    const tools=a.tools.map(tool=>'<details class="sbCopy"><summary>'+text(tool.name)+'</summary>'+
      '<p>'+L('Entrées','Inputs','Invoer')+' · '+list(tool.inputs)+'</p>'+
      '<p>'+L('Obligatoires','Required','Verplicht')+' · '+list(tool.required)+'</p>'+
      '<p>'+L('Sorties','Outputs','Uitvoer')+' · '+list(tool.outputs)+'</p></details>').join('')
    const expiration=new Date(a.expiresAt).toLocaleString(L('fr-BE','en-GB','nl-BE'))
    x.step='inventory'
    show('<div class="sbAccount">'+L('Inventaire seul','Inventory only','Alleen inventaris')+' · MCP '+text(a.version)+'</div>'+
      target(s.endpoint,a.issuer)+requested(a.scopes)+field(L('Droits accordés','Granted scopes','Verleende rechten'),granted)+
      '<small>'+L('Expiration de la session locale','Local session expiry','Lokale sessie vervalt op')+' · '+text(expiration)+'</small>'+
      '<b>'+L('Outils annoncés','Advertised tools','Aangekondigde tools')+' · '+a.tools.length+'</b>'+
      (tools?'<div class="sbChoices">'+tools+'</div>':'')+
      '<small>'+L('Aucun outil exécuté. La déconnexion locale ne révoque pas l’accès sur le serveur.',
        'No tools were run. Disconnecting locally does not revoke access on the server.',
        'Geen tools uitgevoerd. Lokaal loskoppelen trekt de toegang op de server niet in.')+'</small>',
      btn('oauthDisconnect',L('Déconnecter localement','Disconnect locally','Lokaal loskoppelen')))
  }
  function preview(x,d){
    if(!d?.ref||!d.issuer||d.endpoint!==x.endpoint||!scopeList(d.scopes)||
      !['challenge','metadata','default'].includes(d.source)||(d.source==='default')!==(d.scopes.length===0))throw Error()
    x.draft=d
    x.step='preview'
    const source=d.source==='challenge'?L('Demandés par le serveur MCP','Requested by the MCP server','Gevraagd door de MCP-server'):
      d.source==='metadata'?L('Publiés dans les métadonnées','Listed in the metadata','Vermeld in de metadata'):''
    show(target(d.endpoint,d.issuer)+requested(d.scopes)+(source?'<small>'+source+'</small>':'')+warning()+
      '<p>'+L('Choisis ton compte dans le navigateur et vérifie les droits avant d’accepter. Oscar consultera uniquement l’inventaire MCP. Aucun outil exécuté, aucun souvenir lu ou envoyé.',
        'Choose your account in the browser and review permissions before accepting. Oscar will only list MCP tools. No tool will run and no memories will be read or sent.',
        'Kies je account in de browser en controleer de rechten voordat je toestemt. Oscar vraagt alleen de MCP-inventaris op. Geen tools worden uitgevoerd en geen herinneringen worden gelezen of verstuurd.')+'</p>'+
      '<small>'+L('Cet aperçu expire dans 5 minutes. Fermer Oscar ne révoque pas les droits déjà accordés sur le serveur.',
        'This preview expires in 5 minutes. Closing Oscar does not revoke permissions already granted on the server.',
        'Dit overzicht vervalt na 5 minuten. Oscar sluiten trekt eerder verleende rechten op de server niet in.')+'</small>'+
      '<label class="row sbCheck"><input type="checkbox" required autocomplete="off" id="oauthConsent">'+L(
        'J’accepte l’inscription dynamique d’Oscar comme client public, l’ouverture du navigateur système pour OAuth et la consultation de l’inventaire seul.',
        'I agree to register Oscar dynamically as a public client, open the system browser for OAuth and retrieve the inventory only.',
        'Ik geef toestemming om Oscar dynamisch als openbare client te registreren, de systeembrowser voor OAuth te openen en alleen de inventaris op te vragen.')+'</label>',
      btn('oauthAuthorize',L('Confirmer et ouvrir le navigateur','Confirm and open browser','Bevestigen en browser openen'),'','primary','','disabled'))
  }
  document.addEventListener('change',ev=>{
    if(panel?.step!=='preview'||!dialog.open||ev.target.id!=='oauthConsent')return
    const button=$('[data-do=oauthAuthorize]')
    if(button)button.disabled=!ev.target.checked
  })
  async function oauthAct(action){
    if(action==='oauthOpen'){
      if(panel)return
      panel={step:'opening'}
    }else if(!panel||!dialog.open)return
    const x=panel
    const current=()=>panel===x&&dialog.open
    try{
      if(action==='oauthClose'){
        oauthClosed()
        return dialog.close()
      }
      if(action==='oauthOpen'){
        wait(L('Lecture de l’état local…','Checking local status…','Lokale status controleren…'))
        const s=await rpc('oauthStatus',{})
        if(current())status(x,s)
      }else if(action==='oauthDiscover'&&x.step==='ready'){
        x.step='discovering'
        wait(L('Vérification des métadonnées…','Checking metadata…','Metadata controleren…'))
        const d=await rpc('oauthDiscover',{confirmed:true})
        if(current())preview(x,d)
      }else if(action==='oauthAuthorize'&&x.step==='preview'&&$('#oauthConsent')?.checked===true){
        x.step='authorizing'
        wait(L('Autorisation dans le navigateur puis vérification de l’inventaire…','Waiting for browser approval and inventory…','Wachten op toestemming in de browser en de inventaris…'))
        const s=await rpc('oauthAuthorize',{ref:x.draft.ref,confirmed:true})
        if(!current())return
        if(!s.active||s.endpoint!==x.endpoint||s.active.issuer!==x.draft.issuer||
          JSON.stringify(s.active.scopes)!==JSON.stringify(x.draft.scopes))throw Error()
        status(x,s)
      }else if(action==='oauthDisconnect'&&x.step==='inventory'){
        x.step='disconnecting'
        wait(L('Déconnexion locale…','Disconnecting locally…','Lokaal loskoppelen…'))
        const s=await rpc('oauthDisconnect',{confirmed:true})
        if(current())status(x,s)
      }
    }catch{
      if(!current())return
      const notice=x.step==='authorizing'?L(
        'Inventaire non vérifié. Si tu as accepté dans le navigateur, vérifie les autorisations auprès du service.',
        'Inventory unverified. If you approved in the browser, review your permissions with the service.',
        'Inventaris niet geverifieerd. Als je in de browser toestemming hebt gegeven, controleer je rechten bij de dienst.'):
        L('Vérification interrompue. Rouvre cet écran pour vérifier l’état local.',
        'Check interrupted. Reopen this panel to check local status.',
        'Controle onderbroken. Open dit venster opnieuw om de lokale status te controleren.')
      if(pending(x))rpc('oauthCancel',{}).catch(()=>{})
      x.step='error'
      show('<p role="alert">'+notice+'</p>')
    }
  }
  return {oauthAct,oauthClosed}
})()
