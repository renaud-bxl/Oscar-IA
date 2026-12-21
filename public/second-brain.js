'use strict'

// No status check, discovery or search until the person opens this panel.
const {sbCard,sbMission,sbAct,sbClosed,sbLanding}=(()=>{
  let panel=null,launch=null
  const site=()=>typeof base!=='undefined'&&base?.simulation?
    '<a href="https://second-brain.yconlab.net" target="_blank" rel="noopener noreferrer" class="sbSite quiet">second-brain.yconlab.net ↗</a>':
    btn('sbSite','second-brain.yconlab.net <span aria-hidden="true">↗</span>','','sbSite quiet','',
    'title="https://second-brain.yconlab.net"')
  const price=()=>L('Oscar IA est gratuit. Second Brain est un service payant et facultatif.',
    'Oscar IA is free. Second Brain is a paid, optional service.',
    'Oscar IA is gratis. Second Brain is een optionele betaalde dienst.')
  const description=()=>L('Garder une palette, un format ou une décision pour un prochain projet. Chaque recherche ou ajout demande ton accord.',
    'Keep a palette, format or decision for your next project. Each search or addition requires approval.',
    'Bewaar een palet, formaat of beslissing voor je volgende project. Elke zoekopdracht en toevoeging vereist toestemming.')
  // Local fictional cover and palette. Never render notes or account metadata as artwork.
  function promotion(){
    return '<section class="sbPromo"><div class="sbWordmark">'+icon('secondBrain',22)+' Second Brain</div>'+
      '<h3>'+L('Retrouve tes idées d’un projet à l’autre.','Carry your ideas from one project to the next.','Neem je ideeën mee naar je volgende project.')+'</h3>'+
      '<p>'+L('Garde une palette, un cadrage ou une décision. Retrouve-les dans Oscar quand tu démarres un nouveau projet.',
        'Save a palette, a frame or a decision. Find it in Oscar when you start a new project.',
        'Bewaar een kleurpalet, kadrering of beslissing. Vind ze terug in Oscar bij je volgende project.')+'</p>'+
      '<figure class="sbArtwork"><div class="sbCover" aria-hidden="true"><i></i><b>16:9</b></div>'+
      '<figcaption><span>'+L('Exemple fictif · Film de voyage','Fictional example · Travel film','Fictief voorbeeld · Reisfilm')+'</span>'+
      '<span class="sbSwatches" aria-hidden="true"><i></i><i></i><i></i></span></figcaption></figure>'+
      '<div class="sbPricing">'+price()+'</div>'+site()+'</section>'
  }
  function welcome(title,body,foot){
    clearKey()
    modal(title,'<div class="sbColumns" translate="no">'+promotion()+'<div class="sbBody sbAccessPanel">'+body+'</div></div>',foot,'sbDialog sbWelcome')
  }
  // These diagrams use fictional examples only, even when a project is open.
  function intro(){
    const tile=(sample,title,copy)=>'<figure><div aria-hidden="true">'+sample+'</div><figcaption><b>'+title+'</b>'+copy+'</figcaption></figure>'
    const format=L('Format du film','Film format','Filmformaat')
    return '<div class="sbIntro"><p>'+L('Second Brain est une mémoire personnelle facultative. Retrouve tes choix d’un projet à l’autre. Dans Oscar, les résultats personnels restent privés.',
      'Second Brain is an optional personal memory. Recall choices across projects. Personal search results stay private in Oscar.',
      'Second Brain is een optioneel persoonlijk geheugen. Vind keuzes uit eerdere projecten terug. Persoonlijke zoekresultaten blijven privé in Oscar.')+'</p>'+
      '<small>'+L('Exemple fictif · Film de studio','Fictional example · Studio film','Fictief voorbeeld · Studiofilm')+'</small><div class="sbFigures">'+
      tile('<div class="sbPalette"><i></i><i></i><i></i></div>',L('Palette du studio','Studio palette','Studiopalet'),
        L('Choisis la note qui décrit tes trois couleurs.','Pick the note with your three colours.','Kies de notitie met je drie kleuren.'))+
      tile('<div class="sbFrame">16:9</div>',format,L('Retrouve le cadrage retenu pour la série.','Recall the framing for the series.','Vind het gekozen kader terug.'))+
      tile('<div class="sbMini">'+icon('check',14)+' '+format+'<br>'+icon('lock',14)+' '+L('Budget','Budget','Budget')+'</div>',
        L('Avant le plan','Before planning','Vóór het plan'),L('Partage le format et garde le budget privé.','Share the format and keep the budget private.','Deel het formaat en houd het budget privé.'))+
      '</div><b>'+price()+'</b><small>'+L('Aucune synchronisation automatique. Chaque partage exige ton accord.',
        'No automatic sync. Each share needs your approval.','Geen automatische synchronisatie. Je bevestigt elke overdracht.')+'</small></div>'
  }
  const sbCard=()=>'<section class="sbCard panel row wrap" translate="no"><span class="tile">'+icon('secondBrain',23)+'</span><div class="grow">'+
    '<div class="row wrap"><h3>Second Brain</h3>'+site()+'</div><small>'+description()+'</small><small>'+price()+'</small></div>'+
    btn('sbLandingKey',connectLabel(),'key')+'</section>'
  const standalone=()=>typeof base!=='undefined'&&base?.simulation
  const connectLabel=()=>standalone()?L('Brancher votre Second Brain','Connect your Second Brain','Koppel je Second Brain'):
    L('Connecter Second Brain','Connect Second Brain','Second Brain verbinden')
  const advanced=()=>btn('oauthOpen',L('Avancé · MCP / OAuth','Advanced · MCP / OAuth','Geavanceerd · MCP / OAuth'),'','quiet')
  function sbLanding(){
    return '<div class="sbHero"><div class="tile">'+icon('secondBrain',25)+'</div><h1>Second Brain</h1>'+
      '<p>Gardez le fil de vos créations</p></div>'+intro()+
      '<div class="row wrap">'+btn('sbLandingKey',connectLabel(),'key','primary')+site()+'</div>'+
      '<div class="sbOffline">'+icon('lock',16)+' Essai avec un studio fictif. La clé réelle et les envois sont désactivés.</div>'
  }
  function snapshot(){return {id:p.id,name:p.name,team:structuredClone(p.team),brief:p.brief}}
  function sbMission(){
    launch=snapshot()
    return '<div class="sbMission row wrap" translate="no"><div class="grow"><b>Second Brain</b><small>'+
    L('Facultatif · aucun souvenir ajouté','Optional · no memories added','Optioneel · geen herinneringen toegevoegd')+'</small></div>'+
    btn('sbMission',L('Consulter sans partager','View privately','Privé bekijken'),'brain')+'</div>'
  }
  const data=s=>'<bdi translate="no">'+e(s)+'</bdi>'
  const back=()=>btn('sbBack',L('Retour','Back','Terug'),'','quiet')
  const cancel=()=>btn('sbCancel',L('Annuler','Cancel','Annuleren'),'','quiet')
  const preview=action=>btn(action,L('Vérifier la sélection','Review selection','Selectie controleren'),'arrow','primary','','disabled')
  const demo=x=>x.status.mode==='demo'
  const personal=x=>x.status?.personal===true&&!standalone()
  const homeOnly=x=>x.status.homeOnly===true||x.example||x.id==='sb-example'||!p||p.demo||p.id!==x.id
  const permitted=(s,mode)=>s.mode===mode&&(!s.rights||s.rights[mode]===true)
  const effective=(mode,rights,permission)=>(mode===permission||mode==='both')&&rights?.[permission]===true
  const knownRights=s=>typeof s.rights?.read==='boolean'&&typeof s.rights?.write==='boolean'
  const allowed=(s,permission)=>knownRights(s)&&effective(s.mode,s.rights,permission)&&s[permission]===true
  const liveAccess=(x,mode)=>personal(x)&&!homeOnly(x)&&allowed(x.status,mode)
  const liveWrite=x=>!x.options&&liveAccess(x,'write')
  const sampleBatch=x=>demo(x)&&x.id==='sb-example'
  const clearKey=()=>{for(const selector of ['#sbCredential','#sbProbeKey']){
    const el=$(selector)
    if(el)el.value=''
  }}
  const project=x=>'<small>'+L('Projet','Project','Project')+' · '+data(x.name)+'</small>'
  const offline=()=>'<div class="sbOffline">'+icon('lock',15)+L('Simulation hors ligne · aucun envoi à Second Brain ou aux IA','Offline simulation · nothing sent to Second Brain or AI','Offline simulatie · niets verstuurd naar Second Brain of AI')+'</div>'
  const destination=()=>'<div class="sbDest"><b>https://second-brain.yconlab.net</b><small>'+L(
    'Cette clé détermine le cerveau utilisé. Vérifie le compte dans Second Brain.',
    'The key determines the brain used. Check the account in Second Brain.',
    'De sleutel bepaalt het geheugen. Controleer je account in Second Brain.')+'</small></div>'
  const account=x=>demo(x)?offline():personal(x)?destination():'<div class="sbAccount">'+L('Compte Second Brain','Second Brain account','Second Brain-account')+' · '+data(x.status.account)+'</div>'
  const directions=x=>'<div class="sbMeta">'+project(x)+account(x)+'</div>'
  function show(title,body,foot=''){
    clearKey()
    modal(title,'<div class="sbBody" translate="no">'+body+'</div>',foot,'sbDialog')
  }
  function discard(x,ref=x?.draft?.ref){
    if(ref)rpc('sbDiscard',{id:x.id,ref}).catch(()=>{})
    if(x)x.draft=null
  }
  function sbClosed(){
    clearKey()
    if(panel?.authorizing||panel?.sending)rpc('sbDisconnect',{id:panel.id}).catch(()=>{})
    discard(panel)
    panel=null;launch=null
  }
  function current(x){return panel===x&&dialog.open&&(x.example||p?.id===x.id)}
  function leave(x){
    sbClosed()
    if(!x.options||p?.id!==x.id)return close()
    // Back to the ordinary launch dialog with no Second Brain selection.
    act('run').catch(error)
    if($('#reviewPlan'))$('#reviewPlan').checked=x.options.approvePlan
    if($('#previous'))$('#previous').value=x.options.previous||''
    if($('#budget'))$('#budget').value=String(x.options.budget)
  }
  function explain(code){
    switch(code){
      case 'mismatch':return L('Les valeurs reçues et décodées divergent. Accès bloqué.',
        'Received and decoded values differ. Access blocked.','Ontvangen en gedecodeerde waarden verschillen. Toegang geblokkeerd.')
      case 'unauthorized':return L('HTTP 401 · Clé non acceptée. Vérifie que tu utilises une clé Oscar valide. Droits non vérifiés.',
        'HTTP 401 · Key not accepted. Check that you have a valid Oscar key. Permissions unverified.',
        'HTTP 401 · Sleutel niet aanvaard. Controleer je Oscar-sleutel. Rechten niet geverifieerd.')
      case 'forbidden':return L('HTTP 403 · Second Brain refuse cette action. Les autres droits restent à vérifier.',
        'HTTP 403 · Second Brain refused this action. Other permissions are unverified.',
        'HTTP 403 · Second Brain weigert deze actie. Andere rechten zijn niet geverifieerd.')
      case 'protocol':return L('Réponse de Second Brain non conforme. Impossible de valider cette opération.',
        'Unexpected Second Brain response. This operation could not be verified.',
        'Onverwacht antwoord van Second Brain. Deze bewerking kon niet worden bevestigd.')
      case 'changed':return L('Les droits de cette clé ont changé. Session interrompue.',
        'Key permissions changed. Session closed.','De rechten zijn gewijzigd. Sessie gesloten.')
      default:return L('Service indisponible ou délai dépassé. Droits non vérifiés.',
        'Service unavailable or timeout. Permissions unverified.',
        'Dienst niet beschikbaar of time-out. Rechten niet geverifieerd.')
    }
  }
  const recheck=()=>btn('sbRecheck',L('Vérifier de nouveau','Check again','Opnieuw controleren'),'key','primary')
  function personalHome(x,end){
    const s=x.status
    if(!knownRights(s))return show('Second Brain','<p role="alert">'+explain('protocol')+'</p>',
      btn('sbDisconnect',L('Déconnecter','Disconnect','Verbinding verbreken'),'','quiet')+end)
    const grant=mode=>s.rights[mode]?L('autorisée','allowed','toegestaan'):L('refusée','denied','geweigerd')
    const stamp=s.httpStatus===200&&Number.isSafeInteger(s.checkedAt)?
      '<small translate="no">connect · HTTP 200 · '+e(new Date(s.checkedAt).toLocaleTimeString())+
      '<br>can_read = '+s.rights.read+' · can_write = '+s.rights.write+'</small>':''
    const rights='<small>'+L('Droits annoncés par le service','Permissions reported by the service','Door de dienst gemelde rechten')+'</small><div class="sbAccount">'+L('Lecture','Read','Lezen')+' · '+grant('read')+' / '+
      L('Écriture','Write','Schrijven')+' · '+grant('write')+'</div>'+stamp
    if(s.mode==='restricted'){
      const neither=!s.rights.read&&!s.rights.write
      const msg=neither?L('Second Brain accepte la clé et indique deux droits désactivés. Vérifie dans Second Brain que les options concernent cette clé Oscar.',
        'Second Brain accepted the key and reported both permissions off. Check the settings for this Oscar key.',
        'Second Brain aanvaardt de sleutel en meldt dat beide rechten uitstaan. Controleer de instellingen van deze Oscar-sleutel.'):
        L('La clé ne permet pas l’accès demandé. Seuls les accès cochés et autorisés sont activés.',
          'The key does not allow the requested access. Only selected and granted permissions are enabled.',
          'De sleutel biedt de gevraagde toegang niet. Alleen gekozen en toegestane rechten zijn actief.')
      return welcome('Second Brain',rights+'<p class="sbWarn" role="status">'+msg+'</p><small>'+
        L('Aucune session ouverte. Clé effacée. Aucun souvenir demandé ni ajouté.',
          'No session opened. Key cleared. No memories requested or added.',
          'Geen sessie geopend. Sleutel gewist. Geen herinneringen opgevraagd of toegevoegd.')+'</small>',end+recheck())
    }
    const read=allowed(s,'read'),write=allowed(s,'write')&&!x.options
    const local=read&&write?L('Dans Oscar · recherche et ajout sur confirmation','In Oscar · search and add with approval','In Oscar · zoeken en toevoegen na bevestiging'):
      read?L('Dans Oscar · lecture seule','In Oscar · read only','In Oscar · alleen lezen'):
      write?L('Dans Oscar · ajout sur confirmation','In Oscar · add on confirmation','In Oscar · toevoegen na bevestiging'):''
    const actions=(liveAccess(x,'read')?btn('sbRead',L('Rechercher des souvenirs','Search memories','Herinneringen zoeken'),'brain','primary'):'')+
      (liveWrite(x)?btn('sbBatch',L('Choisir les éléments du projet','Choose project items','Projectonderdelen kiezen'),'layers',read?'':'primary'):'')
    welcome('Second Brain',(homeOnly(x)?'':project(x))+destination()+rights+
      (local?'<p role="status">'+local+'</p>':'<div class="sbWarn">'+L('Aucun accès sélectionné n’est disponible ici.',
        'None of the selected permissions are available here.','Geen van de gekozen rechten is hier beschikbaar.')+'</div>')+
      (homeOnly(x)&&local?'<p>'+L('Ouvre un projet pour utiliser les accès autorisés.','Open a project to use the permissions granted.','Open een project om de toegestane opties te gebruiken.')+'</p>':'')+
      actions+'<small>'+L('Chaque recherche et chaque ajout exigent ton accord. Aucun partage avec les IA. Déconnecte-toi pour modifier tes choix.',
        'Approve each search and addition. Nothing is shared with AI. Disconnect to change your choices.',
        'Bevestig elke zoekopdracht en toevoeging. Geen gegevens gedeeld met AI. Verbreek de verbinding om je keuzes te wijzigen.')+'</small>',
      btn('sbDisconnect',L('Déconnecter','Disconnect','Verbinding verbreken'),'','quiet')+end)
  }
  function home(x){
    const s=x.status,sim=demo(x),relay=x.team.some(t=>t.mode==='relay')
    if(x.keyForm){clearKey();x.keyForm=false}
    const end=btn('sbCancel',x.options?L('Retour à la mission','Back to mission','Terug naar opdracht'):L('Fermer','Close','Sluiten'),'','quiet')
    if(s.mode==='off'){
      const notice=personal(x)?
        L('Clé personnelle dédiée à Oscar. Aucune connexion sans validation.',
          'Personal key for Oscar only. Approve before connecting.',
          'Persoonlijke sleutel voor Oscar. Verbinden vereist je toestemming.'):
        L('Le service de connexion par clé Oscar n’est pas encore vérifié pour ce projet. Seule la simulation est disponible.',
          'The Oscar key service is not verified for this project yet. Only simulation is available.',
          'De Oscar-sleuteldienst is nog niet geverifieerd voor dit project. Alleen de simulatie is beschikbaar.')
      return show('Second Brain',intro()+'<div class="sbWarn">'+icon('lock')+notice+'</div>'+site(),
        end+btn('sbKey',connectLabel(),'key','primary'))
    }
    if(personal(x)&&!sim)return personalHome(x,end)
    const canRead=sim||permitted(s,'read')&&x.options&&!relay
    const canWrite=!x.options&&(sim||permitted(s,'write'))
    const row=(action,text,detail,ico)=>btn(action,'<span class="grow"><b>'+text+'</b><small>'+detail+'</small></span>'+icon('chev'),ico,'sbDirection')
    return show('Second Brain',directions(x)+
      (sampleBatch(x)?row('sbBatch',L('Préparer le transfert du projet','Prepare project transfer','Projectoverdracht voorbereiden'),
        L('Choisis les catégories et vérifie chaque élément fictif.','Choose categories and review each fictional item.','Kies categorieën en controleer elk fictief item.'),'layers'):'')+
      (canWrite?row('sbWrite',L('Copier une note vers Second Brain','Copy a note to Second Brain','Een notitie naar Second Brain kopiëren'),
        L('Choisis et vérifie une note du projet.','Choose and review one project note.','Kies en controleer één projectnotitie.'),'note'):'')+
      (canRead?row('sbRead',L('Choisir des souvenirs pour une mission','Choose memories for a mission','Herinneringen voor een opdracht kiezen'),
        L('Recherche et aperçu avant partage avec les IA.','Search and preview before sharing with AI.','Zoek en controleer vóór je met AI deelt.'),'team'):
        relay&&x.options?'<p>'+L('Choisis uniquement des IA connectées automatiquement. Le transfert manuel ne permet pas de vérifier qui reçoit les souvenirs.','Choose only automatically connected AI services. Manual transfers cannot verify who receives your memories.','Kies uitsluitend automatisch verbonden AI-diensten. Bij een handmatige overdracht is de ontvanger niet te controleren.')+'</p>':
        '<p>'+L('Pour choisir des souvenirs, ouvre le lancement de mission avec un accès en lecture.','To choose memories, open the mission launch dialog with read access.','Open het startvenster van de opdracht met leesrechten om herinneringen te kiezen.')+'</p>')+
      '<small>'+(sim?L('Déconnecte la simulation pour effacer les copies temporaires.','Disconnect the simulation to clear temporary copies.','Verbreek de simulatie om tijdelijke kopieën te wissen.'):
        L('Déconnecte cette session pour changer de type d’accès.','Disconnect this session to switch access types.','Verbreek deze sessie om het toegangstype te wijzigen.'))+'</small>',
      btn('sbDisconnect',L('Déconnecter','Disconnect','Verbinding verbreken'),'','quiet')+end)
  }
  function keyMode(){
    const chosen=Array.from(all('[name=sbAccess]:checked'),el=>el.value)
    if(!chosen.length||chosen.some(v=>v!=='read'&&(v!=='write'||panel?.options)))return null
    return chosen.includes('read')&&chosen.includes('write')?'both':chosen[0]
  }
  function readyKey(){
    return !!(panel?.keyForm && keyMode() && $('#sbKeyConsent')?.checked===true && $('#sbCredential')?.value.trim())
  }
  const probeTitle=diagnose=>diagnose?L('Diagnostic sans connexion','Check without signing in','Diagnose zonder aanmelding'):
    L('Tester une clé en lecture seule','Test a read-only key','Een alleen-lezen-sleutel testen')
  function diagnosticReport(r){
    // Whitelist the two flags, HTTP status and locally measured time only.
    // No rendering of response text, error details, account info or credentials.
    if(!Number.isSafeInteger(r?.checkedAt)||r.checkedAt<0||r.checkedAt>8640000000000000)return explain('protocol')
    const http=Number.isInteger(r.httpStatus)&&r.httpStatus>=100&&r.httpStatus<=599?' · HTTP '+r.httpStatus:''
    const stamp='<small translate="no">POST · connect'+http+'<br>'+new Date(r.checkedAt).toISOString()+'</small>'
    const failed=code=>stamp+'<p class="sbWarn" role="alert">'+explain(code)+'</p>'
    if(r.issue&&r.issue!=='mismatch')return failed(r.issue)
    const wire=r.wire,decoded=r.decoded
    if(r.httpStatus!==200||![wire?.can_read,wire?.can_write,decoded?.read,decoded?.write].every(v=>typeof v==='boolean'))
      return failed('protocol')
    const match=!r.issue&&wire.can_read===decoded.read&&wire.can_write===decoded.write
    const neither=!wire.can_read&&!wire.can_write
    const summary=!match?explain('mismatch'):neither?
      L('Les deux valeurs correspondent. Le serveur a renvoyé deux refus. Fais vérifier les droits de cette clé à l’heure UTC indiquée.',
        'Both values match. The server returned two denials. Have the key permissions checked at the UTC time shown.',
        'Beide waarden komen overeen. De server weigert beide rechten. Laat de rechten op het vermelde UTC-tijdstip controleren.'):
      L('Les deux valeurs correspondent. Ce contrôle n’active aucun accès.',
        'Both values match. No access is enabled by this check.','Beide waarden komen overeen. Deze controle activeert geen toegang.')
    return stamp+'<div class="sbTrace"><strong>'+L('Réponse du serveur','Server response','Serverantwoord')+
      '</strong><code>can_read = '+wire.can_read+' · can_write = '+wire.can_write+'</code><strong>'+
      L('Décodage Oscar','Oscar decoding','Decodering door Oscar')+'</strong><code>read = '+decoded.read+' · write = '+decoded.write+
      '</code></div><p role="status" class="'+(match&&!neither?'sbOffline':'sbWarn')+'">'+summary+'</p>'
  }
  const probeReady=()=>panel?.probe&&$('#sbProbeConsent')?.checked===true&&/^os_[0-9a-fA-F]{48}$/.test($('#sbProbeKey')?.value||'')
  function openProbe(x,diagnose=false){
    x.keyForm=false
    x.probe=diagnose?'diagnose':'readOnly'
    const intro=diagnose?L('Avec ta clé Oscar habituelle, compare les droits renvoyés par Second Brain et ceux lus par Oscar. Une seule requête connect. Aucun souvenir consulté ou ajouté. La clé ne sera pas enregistrée.',
      'Use your usual Oscar key to compare the server flags with Oscar’s decoding. One connect request. No memories read or added. The key is not saved.',
      'Vergelijk met je gewone Oscar-sleutel de serverrechten met de decodering door Oscar. Eén connect-verzoek. Geen herinneringen gelezen of toegevoegd. De sleutel wordt niet bewaard.'):
      L('Ce test facultatif demande uniquement les droits déclarés. Aucune session ouverte, aucun souvenir lu ou ajouté.',
      'This optional test checks reported permissions only. No session is opened. No memories are read or added.',
      'Deze optionele test controleert enkel de gemelde rechten. Geen sessie, geen herinneringen gelezen of toegevoegd.')
    show(probeTitle(diagnose),'<p>'+intro+'</p>'+
      '<label>'+(diagnose?L('Clé Oscar','Oscar key','Oscar-sleutel'):L('Clé Oscar de lecture seule','Read-only Oscar key','Oscar-sleutel met alleen leesrecht'))+
      '<input type="password" id="sbProbeKey" placeholder="os_…" autocomplete="off" autocapitalize="off" spellcheck="false" autocorrect="off"></label>'+
      '<small>'+L('Format attendu · os_ et 48 caractères hexadécimaux.','Expected format · os_ and 48 hexadecimal digits.','Verwacht formaat · os_ en 48 hexadecimale tekens.')+'</small>'+
      '<label class="row sbCheck"><input id="sbProbeConsent" type="checkbox" autocomplete="off">'+
      L('J’autorise un seul contrôle de cette clé sur second-brain.yconlab.net.','I approve one key check at second-brain.yconlab.net.',
        'Ik geef toestemming voor één sleutelcontrole op second-brain.yconlab.net.')+'</label>',
      btn('sbKey',L('Retour','Back','Terug'),'','quiet')+btn('sbRunProbe',L('Vérifier sans connecter','Check without connecting','Controleren zonder verbinding'),'lock','primary','','disabled'))
  }
  async function runProbe(x){
    if(!probeReady())return
    const diagnose=x.probe==='diagnose'
    x.busy=true
    x.probe=false
    let report=L('Droits non vérifiés.','Permissions unverified.','Rechten niet geverifieerd.')
    try{
      const pending=rpc(diagnose?'sbDiagnose':'sbCheckReadOnly',{confirmed:true,credential:$('#sbProbeKey').value})
      show(probeTitle(diagnose),'<p role="status">'+L('Contrôle en cours…','Checking…','Controleren…')+'</p>')
      const r=await pending
      if(r?.sbFailure)report=explain(r.sbFailure)
      else if(diagnose)report=diagnosticReport(r)
      else if(typeof r?.read==='boolean'&&typeof r.write==='boolean'&&r.accepted===(r.read&&!r.write)){
        report=r.accepted?L('Lecture autorisée, écriture refusée selon le service.','Service reports read access only.','De dienst meldt enkel leesrechten.'):
          r.write&&!r.read?L('Lecture refusée, écriture autorisée. Ce test exige une clé de lecture seule.',
            'Read denied, write allowed. A read-only key is required for this test.',
            'Lezen geweigerd, schrijven toegestaan. Deze test vereist een alleen-lezen-sleutel.'):
          r.write?L('Contrôle refusé. La clé autorise aussi l’écriture. Utilise une clé limitée à la lecture.',
            'Check refused. This key allows writing. Use a read-only key.','Test geweigerd. De sleutel laat schrijven toe. Gebruik een alleen-lezen-sleutel.'):
          L('Contrôle refusé. Lecture non autorisée.','Check refused. No read access.','Test geweigerd. Geen leesrechten.')
      }
    }catch{}finally{x.busy=false}
    if(current(x))show(probeTitle(diagnose),(diagnose?report:'<p role="status">'+report+'</p>')+'<small>'+
      L('Aucune session ouverte. Aucun souvenir demandé ni ajouté.','No session opened. No memories requested or added.',
        'Geen sessie geopend. Geen herinneringen opgevraagd of toegevoegd.')+'</small>',btn('sbKey',L('Retour','Back','Terug'),'','quiet')+cancel())
  }
  function personalKey(x,invalid=false){
    x.probe=false
    x.keyForm=true
    const choice=(value,label)=>'<label class="row sbOption"><input type="checkbox" autocomplete="off" name="sbAccess" value="'+value+'">'+label+'</label>'
    welcome(connectLabel(),(homeOnly(x)?'':project(x))+
      '<small class="sbLocal">'+icon('lock',15)+L('La mémoire de tes projets reste locale. Aucun envoi automatique.',
        'Project memory stays local. Nothing is sent automatically.',
        'Je projectgeheugen blijft lokaal. Er wordt niets automatisch verstuurd.')+'</small>'+
      (invalid?'<div class="sbWarn" role="alert">'+L('Format attendu : os_ suivi de 48 caractères hexadécimaux. Rien n’a été envoyé.',
        'Expected os_ followed by 48 hexadecimal characters. Nothing sent.',
        'Verwacht os_ gevolgd door 48 hexadecimale tekens. Niets verzonden.')+'</div>':'')+
      '<label>'+L('Clé d’accès Oscar fournie par Second Brain','Oscar access key issued by Second Brain',
        'Oscar-toegangssleutel van Second Brain')+'<input id="sbCredential" type="password" autocomplete="off" placeholder="os_…" aria-describedby="sbHelp" autocapitalize="off" autocorrect="off" spellcheck="false"></label>'+
      '<fieldset class="sbAccess"><legend>'+(x.options?L('Consultation privée','Private viewing','Privé bekijken'):L('Choisis un ou deux accès','Choose one or both permissions','Kies één of beide rechten'))+'</legend>'+
      choice('read',L('Rechercher et consulter des souvenirs','Search and read memories','Herinneringen zoeken en lezen'))+
      (x.options?'':choice('write',L('Ajouter des éléments sélectionnés','Add selected items','Gekozen onderdelen toevoegen')))+'</fieldset>'+
      '<label class="row sbCheck"><input id="sbKeyConsent" type="checkbox" autocomplete="off">'+
      L('J’autorise l’envoi de cette clé à Second Brain pour vérifier l’accès Oscar et les droits accordés.',
        'I allow sending this key to Second Brain to verify Oscar access and granted permissions.',
        'Ik sta toe dat deze sleutel naar Second Brain gaat om de Oscar-toegang en rechten te verifiëren.')+'</label>'+
      '<small id="sbHelp">'+L('Utilise uniquement ta clé Oscar personnelle. La vérification ne lit aucun souvenir. Clé en mémoire 30 minutes maximum.',
        'Use your personal Oscar key only. Verification reads no memories. The key stays in memory for up to 30 minutes.',
        'Gebruik alleen je eigen Oscar-sleutel. Verificatie leest geen herinneringen. De sleutel blijft maximaal 30 minuten in het geheugen.')+'</small>'+
      '<small class="sbTransport">'+L('Connexion HTTPS par clé Oscar. MCP et OAuth sont désactivés.',
        'HTTPS via Oscar key. MCP and OAuth are disabled.','HTTPS met Oscar-sleutel. MCP en OAuth staan uit.')+'</small>'+
      (x.options?'':'<div class="row wrap sbChecks">'+btn('sbDiagnostic',probeTitle(true),'activity','')+
        btn('sbProbe',probeTitle(false),'','quiet')+'</div>'),
      advanced()+btn('sbConnect',L('Essayer hors ligne','Try offline','Offline proberen'),'','quiet','demo')+
      btn('sbCheckKey',L('Vérifier et connecter','Verify and connect','Controleren en verbinden'),'lock','primary','','disabled'))
  }
  function keyScreen(x){
    if(personal(x)&&x.status.mode==='off')return personalKey(x)
    show(connectLabel(),offline()+
      '<p>'+L('Le parcours prévu utilise une clé Oscar personnelle délivrée par Second Brain. Chaque personne choisit son compte et peut retirer cet accès séparément.',
        'The proposed flow uses a personal Oscar key issued by Second Brain. Each person chooses their account and can revoke this access separately.',
        'De voorgestelde koppeling gebruikt een persoonlijke Oscar-sleutel van Second Brain. Elke gebruiker kiest een account en kan de toegang apart intrekken.')+'</p>'+
      '<div class="sbWarn">'+L('Pour utiliser ta clé Oscar, ouvre « Connecter Second Brain » dans l’application de bureau. Ne colle aucune clé dans cet essai.',
        'To use your Oscar key, open “Connect Second Brain” in the desktop app. Never paste a key into this trial.',
        'Open “Second Brain verbinden” in de desktop-app om je Oscar-sleutel te gebruiken. Plak geen sleutel in deze simulatie.')+'</div>'+
      '<div class="sbField">'+icon('key')+L('Clé Oscar · saisie réelle désactivée','Oscar key · real input disabled','Oscar-sleutel · invoer uitgeschakeld')+'</div>'+
      '<small>'+L('Le lien fictif ne copie rien. Recherche et ajout demandent des accords distincts. Aucune suppression, modification ou synchronisation.',
        'The demo link copies nothing. Search and creation require separate approval. No deletion, editing or syncing.',
        'De simulatie kopieert niets. Zoeken en toevoegen vragen aparte toestemming. Geen verwijdering, wijziging of synchronisatie.')+'</small>'+
      '<div class="row wrap">'+site()+advanced()+'</div>',
      back()+btn('sbConnect',L('Utiliser une clé fictive','Use a simulated key','Gebruik een testsleutel'),'key','primary','demo'))
  }
  const categoriesList=()=>({
    project:L('Nom et brief du projet','Project name and brief','Projectnaam en briefing'),
    team:L('Équipe, modes et modèles','Team, modes and models','Team, modi en modellen'),
    notes:L('Notes partagées et liens dans leur texte','Shared notes with inline links','Gedeelde notities met links'),
    private:L('Notes privées · accord supplémentaire','Private notes · separate consent','Privénotities · extra toestemming'),
    missions:L('Missions terminées, briefs, dates, statuts et synthèses','Finished missions, briefs, dates, statuses and summaries','Voltooide opdrachten, briefings, datums, statussen en samenvattingen'),
    decisions:L('Tâches, rôles, corrections et validations des IA','Tasks, roles, AI revisions and approvals','Taken, rollen, AI-correcties en goedkeuringen'),
    creations:L('Créations textuelles validées · nom et contenu','Approved text deliverables · name and contents','Goedgekeurde tekstbestanden · naam en inhoud')
  })
  const exclusions=()=>'<small>'+L('Exclus de ce lot : clés, comptes, chemins locaux, journaux bruts, conversations externes, photos, vidéos et autres fichiers du disque.',
    'Excluded from this batch are keys, accounts, local paths, raw logs, external chats, photos, videos and other files on disk.',
    'Uitgesloten zijn sleutels, accounts, lokale paden, ruwe logboeken, externe chats, foto’s, video’s en andere bestanden op schijf.')+'</small>'
  function categories(x){
    const live=liveWrite(x)
    if(!live&&!sampleBatch(x))return
    discard(x)
    const labels=categoriesList()
    const choices=ids=>ids.map(id=>
      '<label class="row sbOption"><input type="checkbox" autocomplete="off" name="sbGroup" value="'+id+'">'+labels[id]+'</label>').join('')
    const group=(title,ids)=>'<fieldset class="sbAccess"><legend>'+title+'</legend>'+choices(ids)+'</fieldset>'
    const groups=group(L('Connaissances','Knowledge','Kennis'),['project','team','notes','private','missions'])+
      group(L('Décisions des IA','AI decisions','AI-beslissingen'),['decisions'])+
      group(L('Créations textuelles','Text deliverables','Tekstresultaten'),['creations'])
    if(live)return show(L('Que souhaitez-vous transmettre ?','What do you want to send?','Wat wilt u verzenden?'),
      directions(x)+'<small>'+L('Prépare un aperçu local. Tu choisiras ensuite chaque élément à envoyer. Aucun transfert automatique.',
        'Prepare a local preview, then select each item to send. No automatic transfer.',
        'Bekijk eerst een lokaal voorbeeld en kies daarna elk te verzenden onderdeel. Geen automatische overdracht.')+'</small>'+
      '<small>'+L('Les notes sont privées par défaut. « Notes partagées » contient uniquement les notes déjà partagées avec les IA du projet.',
        'Notes are private by default. Shared notes only include notes already shared with the project’s AI team.',
        'Notities zijn standaard privé. Gedeelde notities bevatten alleen notities die al met het AI-team van dit project zijn gedeeld.')+'</small>'+
      groups+exclusions(),back()+preview('sbPrepareBatch'))
    show(L('Que souhaitez-vous transmettre ?','What do you want to send?','Wat wilt u verzenden?'),
      directions(x)+'<b>'+L('Clé fictive acceptée · Oscar · aucun transfert','Test key accepted · Oscar · no transfer','Testsleutel aanvaard · Oscar · niets verzonden')+'</b>'+
      groups+exclusions()+
      '<small>'+L('Transfert automatique désactivé. Seul le lot relu sera simulé.','Automatic transfer disabled. Only your reviewed batch will be simulated.','Automatisch verzenden uitgeschakeld. Alleen uw nagekeken selectie wordt gesimuleerd.')+'</small>',
      btn('sbBack',L('Autres actions','Other actions','Andere acties'),'','quiet')+preview('sbPrepareBatch'))
  }
  function selectedBatch(d){
    const indices=all('[name=sbItem]:checked').map(i=>Number(i.value))
    const valid=indices.length>0&&new Set(indices).size===indices.length&&
      indices.every(i=>Number.isSafeInteger(i)&&i>=0&&i<d.entries.length)
    const includesPrivate=valid&&indices.some(i=>d.entries[i].group==='private')
    return {indices,includesPrivate,valid}
  }
  const quota=write=>'<div class="sbWarn">'+(write?L(
    'Coût annoncé par Second Brain · 1 token par nouvel ajout. À confirmer en production.',
    'Reported cost · 1 token per new memory. Pending live verification.',
    'Gemelde kosten · 1 token per nieuwe herinnering. Nog te bevestigen.'):L(
    'Coût annoncé par Second Brain · 2 tokens par recherche. À confirmer en production.',
    'Reported cost · 2 tokens per search. Pending live verification.',
    'Gemelde kosten · 2 tokens per zoekopdracht. Nog te bevestigen.'))+'</div>'
  function reviewPersonalBatch(x){
    const d=x.draft,labels=categoriesList()
    const items=d.entries.map((n,i)=>
      '<section class="sbCopy sbPick"><label class="row sbCheck"><input type="checkbox" autocomplete="off" name="sbItem" value="'+i+'">'+
      '<span><small>'+e(labels[n.group])+'</small><b>'+data(n.title)+'</b></span></label><pre dir="auto" translate="no">'+e(n.body)+'</pre></section>').join('')
    const privateCheck=d.entries.some(n=>n.group==='private')?
      '<label class="row sbCheck"><input id="sbPrivate" type="checkbox" autocomplete="off" disabled>'+
      L('Je confirme aussi l’envoi des notes privées cochées.','I also approve sending the selected private notes.',
        'Ik bevestig ook de verzending van de gekozen privénotities.')+'</label>':''
    show(L('Vérifier chaque élément','Review each item','Elk onderdeel controleren'),directions(x)+
      '<small>'+L('Vérifie chaque titre et texte avant de le cocher. Le thème envoyé est « projects ». Les notes privées sont signalées comme sensibles.',
        'Review each title and text before selecting it. The theme is “projects”. Private notes are marked as sensitive.',
        'Controleer elke titel en tekst voor je die aanvinkt. Het thema is “projects”. Privénotities worden als gevoelig gemarkeerd.')+'</small>'+
      '<div class="sbBatchItems">'+items+'</div>'+
      '<b role="status">'+L('Sélection','Selected','Geselecteerd')+' · <span id="sbCount">0</span> / '+d.entries.length+'</b>'+
      quota(true)+privateCheck+'<label class="row sbCheck"><input id="sbConfirm" type="checkbox" autocomplete="off" disabled>'+
      L('Je confirme l’envoi des seuls éléments cochés et la consommation possible de tokens. Oscar ne peut pas annuler ces ajouts.',
        'I approve sending only the selected items and possible token use. Oscar cannot undo these additions.',
        'Ik bevestig de verzending van de gekozen onderdelen en mogelijk tokenverbruik. Oscar kan deze toevoegingen niet ongedaan maken.')+'</label>'+
      '<small>'+L('Accord unique valable cinq minutes. Aucun envoi automatique.',
        'One approval valid for five minutes. No automatic transfer.',
        'Eenmalige toestemming voor vijf minuten. Geen automatische overdracht.')+'</small>',
      btn('sbBatch',L('Modifier','Edit','Wijzigen'),'','quiet')+
      btn('sbCommitBatch',L('Envoyer la sélection','Send selection','Selectie verzenden'),'check','primary','','disabled'))
  }
  function receipt(x,r,count){
    if(r?.automatic!==false||typeof r.uncertain!=='boolean'||typeof r.stopped!=='boolean'||
      ![r.sent,r.remaining,r.duplicates].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=count)||r.duplicates>r.sent||
      r.sent+r.remaining>count)throw Error()
    const partial=r.stopped||r.uncertain||r.sent!==count
    const title=partial?L('Envoi interrompu','Transfer stopped','Overdracht gestopt'):
      L('Envoi terminé','Transfer complete','Overdracht voltooid')
    show(title,directions(x)+'<p role="status">'+L('Éléments confirmés','Confirmed items','Bevestigde items')+
      ' · '+r.sent+' / '+count+'<br>'+L('Dont doublons','Including duplicates','Waarvan duplicaten')+' · '+r.duplicates+'<br>'+
      L('Restants','Remaining','Resterend')+' · '+r.remaining+'</p>'+
      (r.reason?'<p role="alert">'+explain(r.reason)+'</p>':'')+
      (r.uncertain?'<b>'+L('Le dernier ajout reste à vérifier.','The last addition is unconfirmed.','De laatste toevoeging is niet bevestigd.')+'</b>':'')+
      (partial?'<p class="sbWarn" role="alert">'+L('Aucun nouvel essai automatique. Déconnecte-toi et vérifie la destination avant toute autre tentative.',
        'No automatic retry. Disconnect and check the destination before trying again.',
        'Geen automatische herhaling. Verbreek de verbinding en controleer de bestemming voordat je opnieuw probeert.')+'</p>':''),
      (partial?btn('sbDisconnect',L('Déconnecter','Disconnect','Verbinding verbreken'),'lock','primary'):back())+cancel())
  }
  function reviewBatch(x){
    if(liveWrite(x))return reviewPersonalBatch(x)
    const d=x.draft,labels=categoriesList()
    const check=(id,label)=>'<label class="row sbCheck"><input id="'+id+'" type="checkbox">'+label+'</label>'
    show(L('Vérifier le lot fictif','Review simulated batch','Simulatie controleren'),directions(x)+
      '<b>Oscar → Second Brain · '+d.entries.length+'</b><div class="sbBatchItems">'+d.entries.map(n=>
        '<div class="sbCopy"><small>'+e(labels[n.group])+'</small><b>'+data(n.title)+'</b><pre>'+e(n.body)+'</pre></div>').join('')+'</div>'+
      '<small>'+L('Un identifiant technique accompagne chaque ajout. Accord unique valable cinq minutes.','Each addition includes a technical ID. One approval valid for five minutes.','Elke toevoeging heeft een technische ID. Eenmalige toestemming voor vijf minuten.')+'</small>'+
      (d.private?check('sbPrivate',L('Inclure les notes privées affichées.','Include the private notes shown.','Getoonde privénotities opnemen.')):'')+
      check('sbConfirm',L('Je valide uniquement ces éléments fictifs.','I approve only these fictional items.','Ik keur alleen deze fictieve items goed.')),
      btn('sbBatch',L('Modifier','Edit','Wijzigen'),'','quiet')+btn('sbCommitBatch',L('Simuler le transfert','Simulate transfer','Overdracht simuleren'),'check','primary','','disabled'))
  }
  function write(x){
    const choices=(x.example||p).notes.map(n=>'<label class="row sbOption"><input type="radio" name="sbNote" value="'+e(n.id)+'"><span class="grow">'+data(n.title)+'</span>'+
      (!n.shared?'<span class="badge">'+icon('lock',13)+L('Privée','Private','Privé')+'</span>':'')+'</label>').join('')
    show(L('Choisis une note','Choose a note','Kies een notitie'),directions(x)+(choices?
      '<small>'+L('Seuls le titre et le texte seront copiés, après confirmation. Limite de 4 000 caractères.','Only the title and text will be copied, after confirmation. Limit of 4,000 characters.','Alleen de titel en tekst worden na bevestiging gekopieerd. Maximaal 4.000 tekens.')+'</small><div class="sbChoices">'+choices+'</div>':
      '<p>'+L('Ajoute d’abord une note dans le cerveau du projet.','First add a note to the project memory.','Voeg eerst een notitie toe aan het projectgeheugen.')+'</p>'),back()+(choices?preview('sbPrepareWrite'):''))
  }
  function read(x){
    const manual=liveAccess(x,'read')
    const results=(x.hits||[]).map(n=>manual?'<div class="sbCopy"><b>'+data(n.title)+'</b><pre dir="auto" translate="no">'+e(n.body)+'</pre></div>':
      '<label class="row sbOption"><input type="checkbox" name="sbMemory" value="'+e(n.id)+'"><span class="grow">'+data(n.title)+'</span></label>').join('')
    show(L('Souvenirs de Second Brain','Second Brain memories','Herinneringen uit Second Brain'),directions(x)+
      '<label for="sbQuery">'+L('Rechercher par mots-clés','Search by keyword','Zoeken op trefwoord')+'</label><div class="row wrap">'+
      '<input class="grow" id="sbQuery" type="search" autocorrect="off" autocomplete="off" spellcheck="false" maxlength="120" placeholder="Studio" value="'+e(x.query)+'">'+
      btn('sbPrepareSearch',L('Vérifier la recherche','Review search','Zoekopdracht nakijken'))+'</div>'+
      (demo(x)?'<small>'+L('Aucune IA nécessaire. Essaie « Studio » ou le titre de ta copie.','No AI needed. Try “Studio” or the title of your copy.','Geen AI nodig. Probeer ‘Studio’ of de titel van je kopie.')+'</small>':
        '<small>'+L('Seuls les mots-clés validés seront envoyés à Second Brain.','Only confirmed keywords will be sent to Second Brain.','Alleen bevestigde trefwoorden worden naar Second Brain gestuurd.')+'</small>')+
      (manual?'<small>'+L('Lecture seule. 10 résultats maximum. Aucun ajout au plan ou partage avec les IA.',
        'Read only. Up to 10 results. No plan updates or AI sharing.','Alleen lezen. Maximaal 10 resultaten. Niets aan het plan toegevoegd of met AI gedeeld.')+'</small>':'')+
      (manual?'<small>'+L('Second Brain choisit les résultats. Certains peuvent ne pas contenir les mots saisis.',
        'Second Brain selects the results. Some may lack the words you entered.',
        'Second Brain kiest de resultaten. Sommige bevatten de zoekwoorden mogelijk niet.')+'</small>':'')+
      (results&&manual?results:results?'<small>'+L('Choisis de 1 à 3 souvenirs. Les extraits et les notes partagées sont limités à 4 000 caractères au total.','Choose 1 to 3 memories. Excerpts and shared notes are limited to 4,000 characters in total.','Kies 1 tot 3 herinneringen. Fragmenten en gedeelde notities mogen samen 4.000 tekens bevatten.')+'</small><div class="sbChoices">'+results+'</div>':
        x.hits?'<p role="status">'+L('Aucun résultat. Essaie un autre mot.','No results. Try another word.','Geen resultaten. Probeer een ander woord.')+'</p>':''),
      back()+(results&&!manual?preview('sbPrepareLookup'):''))
    if(!results)$('#sbQuery')?.focus()
  }
  function beforeQuery(x){
    const d=x.draft,lookup=!!d.records
    const title=lookup?L('Vérifie les souvenirs à consulter','Review memories to read','Controleer de herinneringen'):
      L('Vérifie les mots-clés','Review keywords','Controleer de trefwoorden')
    const action=lookup?L('Confirmer la consultation','Confirm reading','Lezen bevestigen'):
      L('Confirmer la recherche','Confirm search','Zoekopdracht bevestigen')
    const info=lookup?
      L('Seuls les identifiants ci-dessous servent à demander le contenu. Aucun partage avec les IA à cette étape.',
        'Only the IDs below are used to request the contents. Nothing goes to AI yet.',
        'Alleen de onderstaande ID’s worden gebruikt om de inhoud op te vragen. Er gaat nog niets naar AI.'):
      L('La recherche porte uniquement sur ces mots-clés. Aucun contenu du projet ne sera ajouté.',
        'Only these keywords are used. No project content will be added.',
        'Alleen deze trefwoorden worden gebruikt. Er wordt geen projectinhoud toegevoegd.')
    show(title,directions(x)+'<p>'+info+'</p>'+(lookup?d.records.map(r=>'<div class="sbCopy"><b>'+data(r.title)+'</b><small>ID · '+data(r.id)+'</small></div>').join(''):
      '<div class="sbCopy"><b>'+data(d.query)+'</b></div>'+(personal(x)&&!demo(x)?quota(false):'')),
      back()+btn(lookup?'sbPrepareRead':'sbSearch',action,'check','primary'))
  }
  function missionDetails(d){
    if(!d.team)return ''
    const block=(label,content)=>'<div class="sbCopy"><b>'+data(label)+'</b><pre dir="auto">'+e(content)+'</pre></div>'
    return '<details><summary>'+L('Brief, notes partagées et fichiers inclus','Brief, shared notes and files included','Briefing, gedeelde notities en bestanden')+'</summary>'+
      block('Brief',d.brief)+d.notes.map(n=>block(n.title,n.body)).join('')+d.files.map(f=>block(f.path,f.content)).join('')+
      '<small>'+L('Plafond de requêtes','Request cap','Aanvraaglimiet')+' · '+d.budget+' · '+
      (d.approvePlan?L('Plan à valider','Plan review required','Plan nakijken'):L('Plan automatique','Automatic plan','Automatisch plan'))+'</small></details>'
  }
  function review(x){
    const d=x.draft,writing=!d.memories,sim=demo(x)
    const items=writing?[d]:d.memories
    const dest=writing?'Second Brain · '+data(d.account):
      ((d.team||x.team).map(t=>data(t.id)+' · '+data(t.model)+' ('+data(t.mode)+')').join('<br>')||
        L('Simulation sans équipe','Simulation without a team','Simulatie zonder team'))
    const check=(id,text)=>'<label class="row sbCheck"><input id="'+id+'" type="checkbox" required>'+text+'</label>'
    const action=writing?(sim?L('Simuler la copie','Simulate copy','Kopiëren simuleren'):L('Envoyer à Second Brain','Send to Second Brain','Naar Second Brain sturen')):
      (sim?L('Simuler le partage','Simulate sharing','Delen simuleren'):L('Partager et lancer la mission','Share and start mission','Delen en opdracht starten'))
    show(writing?L('Vérifie la copie','Review copy','Kopie controleren'):L('Vérifie le partage','Review sharing','Delen controleren'),
      project(x)+(sim?offline():writing?'':account(x))+
      '<div class="sbDest"><small>'+L('Destination','Destination','Bestemming')+'</small><b>'+dest+'</b></div>'+
      items.map(n=>'<div class="sbCopy"><b>'+data(n.title)+'</b><pre dir="auto" translate="no">'+e(n.body)+'</pre></div>').join('')+
      (writing?'':missionDetails(d))+
      (writing?'<small>'+L('Une nouvelle copie sera créée. La note locale ne changera pas. Retire toute information confidentielle avant de continuer.','A new copy will be created. Your local note stays unchanged. Remove confidential information before continuing.','Er wordt een kopie gemaakt. Je lokale notitie blijft ongewijzigd. Verwijder eerst vertrouwelijke gegevens.')+'</small>':
        '<p>'+L('Après accord, Oscar revérifierait les souvenirs auprès de Second Brain avant de les transmettre dès la préparation du plan. Une IA distante pourrait en reprendre des extraits dans l’historique ou les fichiers.',
          'After approval, Oscar would recheck these memories with Second Brain and share them from the planning stage. Remote AI could repeat excerpts in history or files.',
          'Na akkoord zou Oscar deze herinneringen bij Second Brain controleren en vanaf de planning delen. Externe AI kan fragmenten in de geschiedenis of bestanden opnemen.')+'</p>')+
      (d.private?check('sbPrivate',L('Je choisis de copier cette note privée.','I choose to copy this private note.','Ik kies ervoor deze privénotitie te kopiëren.')):'')+
      check('sbConfirm',sim?L('Je confirme cette simulation hors ligne.','I confirm this offline simulation.','Ik bevestig deze offline simulatie.'):
        writing?L('Je confirme l’envoi de ce titre et de ce texte à ce compte.','I confirm sending this title and text to this account.','Ik bevestig het versturen van deze titel en tekst naar dit account.'):
          L('Je partage ces extraits avec toutes les IA indiquées pour cette mission uniquement.','I share these excerpts with all listed AI services for this mission only.','Ik deel deze fragmenten met alle genoemde AI-diensten voor deze opdracht alleen.'))+
      '<small>'+L('Cet aperçu expire après 5 minutes.','This preview expires after 5 minutes.','Dit voorbeeld vervalt na 5 minuten.')+'</small>',
      back()+btn(writing?'sbCommitWrite':'sbCommitRead',action,'check','primary','','disabled'))
  }
  function done(x,writing){
    const text=writing?(demo(x)?
      L('Copie simulée. Recherche son titre pour retrouver cette copie temporaire.','Copy simulated. Search its title to find the temporary copy.','Kopie gesimuleerd. Zoek op de titel om de tijdelijke kopie terug te vinden.'):
      L('La note a été copiée dans Second Brain.','Note copied to Second Brain.','De notitie is naar Second Brain gekopieerd.')):
      L('Partage simulé. Aucune mission lancée.','Sharing simulated. No mission started.','Delen gesimuleerd. Er is geen opdracht gestart.')
    show('Second Brain',(demo(x)?offline():'')+'<p role="status">'+text+'</p>',back()+btn('sbCancel',L('Terminé','Done','Klaar'),'check','primary'))
  }
  async function sbAct(a,v){
    if(a==='sbSite')return rpc('helpLink',{id:'second-brain'})
    if(a==='sbOpen'||a==='sbMission'||a==='sbLandingKey'){
      const target=a==='sbMission'?launch:p&&snapshot()
      sbClosed()
      const options=a==='sbMission'?{previous:$('#previous')?.value,approvePlan:!!$('#reviewPlan')?.checked,budget:Number($('#budget')?.value)}:null
      if(p&&target?.id!==p.id)throw Error(L('Relance la mission.','Reopen the mission.','Open de opdracht opnieuw.'))
      panel={...target,options}
      show('Second Brain','<small role="status">'+L('Ouverture…','Opening…','Openen…')+'</small>')
      // The global account entry must also work after a tour of the
      // portfolio demo. Authorize in the neutral landing context only,
      // never against a demo project's notes or history.
      if(!p||(a==='sbLandingKey'&&p.demo&&!standalone())){
        const opening=panel,example=await rpc('sbExample')
        if(opening!==panel||!dialog.open)return
        panel={...example,example,options:null}
      }
    }
    const x=panel
    if(!x||!current(x)||x.busy)return
    const call=async(name,body={})=>{
      const result=await rpc(name,{id:x.id,...body})
      if(result?.sbFailure)throw Object.assign(Error('Second Brain'),{sbFailure:result.sbFailure})
      return result
    }
    if(a==='sbRecheck'&&personal(x)&&['restricted','off'].includes(x.status.mode)){
      x.status={personal:true,homeOnly:x.status.homeOnly,mode:'off'}
      return personalKey(x)
    }
    if(a==='sbCancel')return leave(x)
    if(a==='sbKey')return x.status?.mode==='off'?keyScreen(x):undefined
    if(a==='sbDiagnostic'&&x.keyForm&&!x.options&&personal(x)&&x.status.mode==='off')return openProbe(x,true)
    if(a==='sbProbe'&&x.keyForm&&!x.options&&personal(x)&&x.status.mode==='off')return openProbe(x)
    if(a==='sbRunProbe'&&x.probe&&personal(x)&&x.status.mode==='off')return runProbe(x)
    if(a==='sbBatch')return categories(x)
    if(a==='sbBack'){
      const d=x.draft
      discard(x)
      if(personal(x)&&!demo(x))return d?.query&&liveAccess(x,'read')?read(x):home(x)
      return d?(d.memories||d.records||d.query?read(x):write(x)):home(x)
    }
    if(personal(x)&&!demo(x)){
      if(['sbWrite','sbPrepareWrite','sbCommitWrite','sbPrepareLookup','sbPrepareRead','sbCommitRead'].includes(a))return
      if(['sbRead','sbPrepareSearch','sbSearch'].includes(a)&&!liveAccess(x,'read'))return
      if(a==='sbRead')return startRead(x)
    }
    if(a==='sbWrite')return !x.options&&(demo(x)||permitted(x.status,'write'))?write(x):undefined
    if(a==='sbRead'){
      if(!demo(x)&&(!permitted(x.status,'read')||!x.options||x.team.some(t=>t.mode==='relay')))return
      return startRead(x)
    }
    const committing=a==='sbCommitWrite'||a==='sbCommitRead'||a==='sbCommitBatch'
    x.busy=true
    try{
      if(a==='sbCheckKey'){
        if(!personal(x)||x.status.mode!=='off'||!readyKey())return
        if(!/^os_[0-9a-fA-F]{48}$/.test($('#sbCredential').value))return personalKey(x,true)
        const mode=keyMode()
        x.authorizing=true
        // Do not retain the field value in panel state, the DOM or diagnostics.
        const pending=call('sbConnect',{mode,credential:$('#sbCredential').value,confirmed:true})
        clearKey()
        x.keyForm=false
        show('Second Brain','<p role="status">'+L('Vérification de la clé et des droits…','Checking key and permissions…',
          'Sleutel en rechten controleren…')+'</p>')
        const s=await pending
        if(!current(x))return
        if(s.personal!==true||typeof s.rights?.read!=='boolean'||typeof s.rights?.write!=='boolean'||
            s.read!==effective(mode,s.rights,'read')||s.write!==effective(mode,s.rights,'write')||
            s.mode!==(s.read&&s.write?'both':s.read?'read':s.write?'write':'restricted')){
          await call('sbDisconnect').catch(()=>{})
          throw Error()
        }
        x.authorizing=false
        x.status=s
        return home(x)
      }
      if(a==='sbPrepareBatch'&&(sampleBatch(x)||liveWrite(x))){
        const selection=all('[name=sbGroup]:checked').map(i=>i.value)
        if(!selection.length)return
        const d=await call(a,{selection})
        if(!current(x)||d.mode!==x.status.mode||d.account!==x.status.account)return discard(x,d.ref)
        x.draft=d
        return reviewBatch(x)
      }
      if(a==='sbCommitBatch'){
        if(!x.draft?.entries||!$('#sbConfirm')?.checked)return
        const privateConfirmed=!!$('#sbPrivate')?.checked
        if(liveWrite(x)){
          const {indices,valid,includesPrivate}=selectedBatch(x.draft)
          if(!valid||includesPrivate&&!privateConfirmed)return
          const {ref}=x.draft
          x.draft=null
          x.sending=true
          show('Second Brain','<p role="status">'+L('Envoi en cours. Fermer arrête les ajouts suivants. Vérifie dans Second Brain les éléments déjà reçus avant tout nouvel essai.',
            'Sending. Closing stops further additions. Check received items before retrying.',
            'Bezig met verzenden. Sluiten stopt verdere toevoegingen. Controleer ontvangen items voor je opnieuw probeert.')+'</p>')
          const result=await call(a,{ref,confirmed:true,privateConfirmed:includesPrivate&&privateConfirmed,indices})
          x.sending=false
          if(current(x))receipt(x,result,indices.length)
          return
        }
        if(!sampleBatch(x))return
        if(x.draft.private&&!privateConfirmed)return
        const {ref}=x.draft
        x.draft=null
        const {simulated}=await call(a,{ref,confirmed:true,privateConfirmed})
        if(current(x))show('Second Brain',offline()+'<p role="status">'+e(simulated)+' '+L('élément(s) copiés dans la simulation. Aucun transfert automatique.',
          'item(s) copied in the demo. No automatic transfer.','item(s) gekopieerd in de simulatie. Geen automatische overdracht.')+'</p>',back()+cancel())
        return
      }
      if(['sbOpen','sbMission','sbLandingKey','sbConnect','sbDisconnect'].includes(a)){
        if(a==='sbConnect'&&(v!=='demo'||x.status?.mode!=='off'))return
        clearKey()
        x.keyForm=false
        x.status=await call(a==='sbConnect'?a:a==='sbDisconnect'?a:'sbStatus',a==='sbConnect'?{mode:v}:{})
        x.authorizing=false
        if(current(x)){
          if(a==='sbLandingKey'&&x.status.mode==='off')return keyScreen(x)
          if(a==='sbConnect'&&demo(x)&&x.id==='sb-example')return categories(x)
          if(!personal(x)&&x.options&&permitted(x.status,'read')&&x.team.every(t=>t.mode!=='relay'))return startRead(x)
          return home(x)
        }
        return
      }
      if(a==='sbPrepareSearch'){
        const query=$('#sbQuery').value.trim()
        if(!query)throw Error(L('Indique un mot-clé.','Enter a keyword.','Vul een trefwoord in.'))
        x.hits=null
        const d=await call(a,{query})
        if(!current(x)||d.mode!==x.status.mode||d.account!==x.status.account)return discard(x,d.ref)
        x.query=d.query
        x.draft=d
        return beforeQuery(x)
      }
      if(a==='sbSearch'){
        if(!x.draft?.query)return
        const {ref}=x.draft
        x.draft=null
        x.hits=await call(a,{ref,confirmed:true})
        if(current(x))read(x)
        return
      }
      if(a==='sbPrepareWrite'||a==='sbPrepareLookup'){
        const writing=a==='sbPrepareWrite'
        const noteId=$('[name=sbNote]:checked')?.value
        const ids=all('[name=sbMemory]:checked').map(i=>i.value)
        if(writing?!noteId:!ids.length||ids.length>3)return
        const d=await call(a,writing?{noteId}:{ids})
        if(!current(x)||d.mode!==x.status.mode||d.account!==x.status.account)return discard(x,d.ref)
        x.draft=d
        return writing?review(x):beforeQuery(x)
      }
      if(a==='sbPrepareRead'){
        if(!x.draft?.records)return
        const {ref}=x.draft
        x.draft=null
        const d=await call(a,{ref,confirmed:true,options:x.options||{}})
        if(!current(x)||d.mode!==x.status.mode||d.account!==x.status.account)return discard(x,d.ref)
        x.draft=d
        return review(x)
      }
      if(!committing||!x.draft||x.draft.entries||!$('#sbConfirm')?.checked)return
      const {ref,private:privateNote,memories}=x.draft
      const privateConfirmed=!!$('#sbPrivate')?.checked
      const writing=a==='sbCommitWrite'
      if(privateNote&&!privateConfirmed||writing===!!memories)return
      x.draft=null
      if(writing)await call('sbCommitWrite',{ref,confirmed:true,privateConfirmed})
      else if(demo(x))await call('sbSimulate',{ref,confirmed:true})
      else{
        if(!x.options)throw Error(L('Relance la mission.','Reopen the mission.','Open de opdracht opnieuw.'))
        await call('run',{team:x.team,brief:x.brief,...x.options,secondBrain:{ref,confirmed:true}})
        if(current(x))return change('project',x.id)
        return
      }
      if(current(x))done(x,writing)
    }catch(err){
      if(!current(x))return
      if(a==='sbPrepareBatch'&&liveWrite(x)&&!err?.sbFailure){
        // Preview is entirely local. Never echo a bridge error or infer a permission refusal.
        discard(x)
        const groups=all('[name=sbGroup]:checked').map(i=>i.value)
        const noShared=groups.length===1&&groups[0]==='notes'&&p?.id===x.id&&
          Array.isArray(p.notes)&&!p.notes.some(note=>note?.shared===true)
        const reason=noShared?L('Aucune note partagée dans ce projet. Les notes privées restent exclues.',
          'There are no shared notes in this project. Private notes stay excluded.',
          'Dit project bevat geen gedeelde notities. Privénotities blijven uitgesloten.'):
          L('Aperçu local indisponible. Vérifie que les catégories contiennent des éléments admissibles et que le projet est à jour.',
            'Local preview unavailable. Check that the selected categories have eligible items and the project is up to date.',
            'Lokaal voorbeeld niet beschikbaar. Controleer of er geschikte items zijn en het project actueel is.')
        return show('Second Brain','<p role="alert">'+reason+'</p><small>'+L(
          'Rien n’a été envoyé à Second Brain.','Nothing was sent to Second Brain.','Niets naar Second Brain verzonden.')+'</small>',
          back()+btn('sbBatch',L('Revoir la sélection','Review selection','Selectie nakijken'),'','primary'))
      }
      if(a==='sbCheckKey'||personal(x)&&!demo(x)){
        clearKey()
        x.keyForm=false
        discard(x)
        if(err?.sbFailure){
          x.status={personal:true,homeOnly:x.status?.homeOnly,mode:'off'}
          return show('Second Brain','<p class="sbWarn" role="alert">'+explain(err.sbFailure)+'</p><small>'+
            L('Aucune relance automatique. La prochaine vérification exige une nouvelle saisie et ton accord.',
              'No automatic retry. A fresh key entry and approval are required.',
              'Geen automatische herhaling. Vul de sleutel opnieuw in en geef toestemming.')+'</small>',cancel()+recheck())
        }
        return show('Second Brain','<p role="alert">'+L(
          'Opération non confirmée. Déconnecte-toi et vérifie ton compte et tes droits. Aucun nouvel essai automatique.',
          'Operation unconfirmed. Disconnect and check your account and permissions. No automatic retry.',
          'Actie niet bevestigd. Verbreek de verbinding en controleer je account en rechten. Geen automatische herhaling.')+'</p>',
          cancel()+btn('sbDisconnect',L('Déconnecter','Disconnect','Verbinding verbreken'),'lock','primary'))
      }
      const reason=tr(err.message||String(err))
      if(committing||!x.status||['sbConnect','sbDisconnect','sbSearch','sbPrepareRead'].includes(a)){
        show('Second Brain','<p role="alert">'+e(reason)+'</p>',cancel())
        return
      }
      throw Error(reason)
    }finally{x.busy=false;x.authorizing=false;x.sending=false}
  }
  function startRead(x){x.hits=null;x.query='';read(x)}
  function keyChanged(ev){
    if(panel?.probe&&dialog.open){
      if(ev.target.id==='sbProbeKey')$('#sbProbeConsent').checked=false
      const submit=$('[data-do=sbRunProbe]')
      if(submit)submit.disabled=!probeReady()
      return
    }
    if(!panel?.keyForm||!dialog.open)return
    const el=ev.target,button=$('[data-do=sbCheckKey]')
    if(el.id==='sbCredential'||el.name==='sbAccess'){
      const approval=$('#sbKeyConsent')
      if(approval)approval.checked=false
    }
    if(button)button.disabled=!readyKey()
  }
  document.addEventListener('input',keyChanged)
  document.addEventListener('change',ev=>{
    if(!panel||!dialog.open)return
    const el=ev.target
    if(panel.keyForm||panel.probe)return keyChanged(ev)
    if(panel.draft?.entries&&liveWrite(panel)&&
      (el.name==='sbItem'||el.id==='sbConfirm'||el.id==='sbPrivate')){
      const {valid,indices,includesPrivate}=selectedBatch(panel.draft)
      const consent=$('#sbConfirm'),privacy=$('#sbPrivate')
      if(el.name==='sbItem'){
        consent.checked=false
        consent.disabled=!valid
        if(privacy){privacy.checked=false;privacy.disabled=!includesPrivate}
        $('#sbCount').textContent=String(indices.length)
      }
      $('[data-do=sbCommitBatch]').disabled=!valid||!consent.checked||includesPrivate&&!privacy?.checked
      return
    }
    if(el.name==='sbGroup')$('[data-do=sbPrepareBatch]').disabled=!all('[name=sbGroup]:checked').length
    if(el.name==='sbNote')$('[data-do=sbPrepareWrite]').disabled=!$('[name=sbNote]:checked')
    if(el.name==='sbMemory'){
      const n=all('[name=sbMemory]:checked').length
      for(const row of all('[name=sbMemory]'))row.disabled=!row.checked&&n>=3
      $('[data-do=sbPrepareLookup]').disabled=!n||n>3
    }
    if(el.id==='sbConfirm'||el.id==='sbPrivate'){
      const button=panel.draft?.entries?$('[data-do=sbCommitBatch]'):$('[data-do=sbCommitRead],[data-do=sbCommitWrite]')
      if(button)button.disabled=!$('#sbConfirm').checked||!!panel.draft?.private&&!$('#sbPrivate')?.checked
    }
  })
  document.addEventListener('keydown',ev=>{
    if(ev.target.id==='sbQuery'&&ev.key==='Enter'&&!ev.isComposing){
      ev.preventDefault()
      $('[data-do=sbPrepareSearch]')?.click()
    }
  })
  return {sbCard,sbMission,sbAct,sbClosed,sbLanding}
})()
