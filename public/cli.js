'use strict'

// Detection and rehearsal are separate, explicit actions. No project, key,
// executable path or real command is accepted from the renderer.
const {cliAct,cliClosed}=(()=>{
  let state
  const clients=['gencode','muse']
  const name=id=>id==='gencode'?'GenCode CLI':'Muse Code'
  const close=()=>btn('close',L('Fermer','Close','Sluiten'),'','quiet')
  const back=()=>btn('cliBack',L('Retour','Back','Terug'),'','quiet')
  const active=x=>state===x && dialog.open
  const discard=d=>{if(typeof d?.ref==='string' && d.ref)rpc('cliDiscard',{ref:d.ref}).catch(()=>{})}
  function cliClosed(){
    discard(state?.draft)
    state=null
  }
  function show(body,footer){
    modal(L('Connecter un agent CLI','Connect a CLI agent','Een CLI-agent verbinden'),
      '<div class="muBody" translate="no"><div class="muOffline">'+icon('lock',15)+
      L('Simulation locale · Connexion réelle bloquée. Aucun agent lancé.',
        'Local simulation · Live connection blocked. No agent started.',
        'Lokale simulatie · Echte verbinding geblokkeerd. Geen agent gestart.')+'</div>'+body+'</div>',
      footer,'muDialog')
  }
  function signature(item){
    if(item?.wrapper===true)return L('Lanceur seul · bloqué','Launcher only · blocked','Alleen startscript · geblokkeerd')
    if(item?.found!==true)return item?.found===false?L('Non détecté','Not detected','Niet gevonden'):
      L('Non vérifié','Not checked','Niet gecontroleerd')
    if(item.signature==='valid')return L('Signature valide · accès non vérifié',
      'Valid signature · access unverified','Geldige handtekening · toegang niet geverifieerd')
    return item.signature==='failed'?L('Échec du contrôle de signature · bloqué','Signature check failed · blocked','Handtekeningcontrole mislukt · geblokkeerd'):
      L('Signature inconnue · bloqué','Unknown signature · blocked','Onbekende handtekening · geblokkeerd')
  }
  function inventory(id,data){
    if(!data)return ''
    const line=(label,info)=>'<div class="row spread wrap"><b>'+label+'</b><small>'+info+'</small></div>'
    const app=data.museApp===true?L('Détectée','Detected','Gevonden'):
      data.museApp===false?L('Non détectée','Not detected','Niet gevonden'):L('Non vérifiée','Not checked','Niet gecontroleerd')
    return '<div role="status">'+line(L('CLI autonome','Standalone CLI','Losse CLI'),signature(data[id]))+
      (data.platform!=='darwin'?'':id==='gencode'?line(L('Intégré à Genspark','Bundled with Genspark','Ingebouwd in Genspark'),signature(data.embedded)):
        line(L('Application Muse','Muse app','Muse-app'),app))+'</div>'
  }
  const prerequisites=id=>id==='gencode'?
    L('Pour coder dans un dossier uniquement. L’utilisateur valide un code d’appareil dans son navigateur. L’utilisation peut consommer les crédits de son compte Genspark.',
      'For coding in one folder only. The user approves a device code in a browser. Usage may consume credits from their Genspark account.',
      'Alleen om in één map te programmeren. De gebruiker bevestigt een apparaatcode in de browser. Dit kan tegoed van het eigen Genspark-account verbruiken.'):
    L('Il faut d’abord approuver le dossier, puis utiliser le navigateur ou une clé personnelle selon le compte. Sans interface, prévoir une clé. Abonnement ou tarif variable. Le protocole versionné « muse serve » reste inactif.',
      'Trust the folder first, then use a browser or a personal key depending on the account. Plan for a key in headless mode. Subscription or variable charges. The versioned “muse serve” protocol stays off.',
      'Vertrouw eerst de map en gebruik dan de browser of een persoonlijke sleutel, afhankelijk van het account. Voor gebruik zonder interface is een sleutel voorzien. Abonnement of variabele kosten. Het versiegebonden protocol “muse serve” blijft uit.')
  function home(x){
    x.step='home'
    const cards=clients.map(id=>'<fieldset><legend>'+name(id)+'</legend>'+inventory(id,x.data)+
      (x.data?.[id]?.found===false?'<small>'+L('La commande autonome est requise pour un futur raccordement. Oscar ne l’installe pas.',
        'A standalone CLI is required for future use. Oscar does not install it.',
        'Voor toekomstig gebruik is een losse CLI nodig. Oscar installeert die niet.')+'</small>':'')+
      '<p class="muDetail" id="cliInfo-'+id+'">'+prerequisites(id)+'</p><div class="row wrap">'+
      btn('cliConnect',L('Connecter','Connect','Verbinden'),'lock','',id,'disabled aria-describedby="cliInfo-'+id+'"')+
      btn('cliPrepare',L('Préparer un essai','Preview a trial','Proef voorbereiden'),'chev','',id,
        'aria-label="'+L('Préparer un essai','Preview a trial','Proef voorbereiden')+' · '+name(id)+'"')+'</div></fieldset>').join('')
    show('<p>'+L('Chaque utilisateur doit utiliser son propre compte. Les agents en ligne de commande sont distincts des applications et des API.',
      'Each person must use their own account. Command-line agents are separate from apps and APIs.',
      'Iedereen moet een eigen account gebruiken. Opdrachtregelagenten staan los van apps en API’s.')+'</p>'+
      '<div class="row wrap">'+btn('cliInspect',L('Détecter sur cet ordinateur','Detect on this computer','Op deze computer zoeken'),'cpu')+
      '<small class="grow">'+L('Vérification locale sans connexion au compte.','Local check without account access.',
        'Lokale controle zonder accounttoegang.')+'</small></div>'+cards,close())
  }
  function review(d){
    const check=(id,label)=>'<label class="muCheck"><input id="'+id+'" type="checkbox" autocomplete="off" required>'+label+'</label>'
    show('<h3>'+name(d.id)+'</h3><small>'+prerequisites(d.id)+'</small>'+
      '<div><b>'+L('Connexion et commande fictives','Mock sign-in and command','Fictieve aanmelding en opdracht')+
      '</b><pre dir="auto">'+e(d.login)+'\n'+e(d.command)+'</pre></div><div><b>'+
      L('Consigne fictive','Sample prompt','Fictieve instructie')+'</b><pre dir="auto">'+e(d.prompt)+'</pre></div>'+
      '<div class="muQuote"><b>'+L('Simulation uniquement','Simulation only','Alleen simulatie')+'</b><strong>0 USD</strong></div>'+
      '<p>'+L('Dossier fictif « Studio » · aucun fichier. Compte de démonstration · aucune autorisation. Avant tout usage réel, vérifier le dossier et le compte facturé. Une clé déjà configurée peut remplacer la session du navigateur.',
        'Sample folder “Studio” · no files. Demo account · no authorization. Check the folder and billed account before live use. A configured key can override browser sign-in.',
        'Voorbeeldmap “Studio” · geen bestanden. Demoaccount · geen toestemming. Controleer voor echt gebruik de map en het gefactureerde account. Een ingestelde sleutel kan de browsersessie vervangen.')+'</p>'+
      '<small>'+L('Coût réel inconnu. Aucune commande ne sera exécutée.',
        'Live cost unknown. No command will run.','Werkelijke kosten onbekend. Geen opdracht wordt uitgevoerd.')+'</small>'+
      check('cliContent',L('Je valide cet exemple fictif.','I approve this fictional example.','Ik bevestig dit fictieve voorbeeld.'))+
      check('cliCost',L('Je confirme uniquement la simulation à 0 USD.','I approve only the 0 USD simulation.',
        'Ik bevestig alleen de simulatie van 0 USD.')),
      back()+btn('cliSimulate',L('Simuler','Simulate','Simuleren'),'play','primary','','disabled'))
  }
  const confirmed=()=>$('#cliContent')?.checked===true && $('#cliCost')?.checked===true
  document.addEventListener('change',ev=>{
    if(!state?.draft || !['cliContent','cliCost'].includes(ev.target.id))return
    const b=$('[data-do=cliSimulate]')
    if(b)b.disabled=!confirmed()
  })
  const native=()=>typeof window!=='undefined' && !!(window.oscarNative||window.oscarDesktop)
  const actions=()=>btn('cliRescan',L('Vérifier à nouveau','Check again','Opnieuw controleren'),'refresh','quiet')+close()
  function nativeModal(body,footer){
    modal(L('Connexion CLI','CLI connection','CLI-verbinding'),'<div class="muBody cliNative" translate="no">'+body+'</div>',footer,'muDialog')
  }
  function nativeCards(x){
    x.step='home'
    const list=['muse','gencode','manus']
    if(list.includes(x.focus))list.unshift(...list.splice(list.indexOf(x.focus),1))
    const row=(id)=>{
      const data=x.data,info=data[id],unlisted=id==='manus',valid=!data.trustCheckFailed && info?.canLogin===true && !!info.ref && !unlisted
      const app=id==='muse'?data.museApp:id==='gencode'?data.gensparkApp:data.manusApp
      const appName=id==='muse'?'Muse.app':id==='gencode'?'Genspark':'Manus Studio'
      const label=unlisted?'Manus':id==='gencode'?'Genspark · GenCode CLI':'Meta · Muse Code'
      const why=unlisted?
        L('Manus Studio peut utiliser le terminal. Aucune commande officielle pour connecter Oscar n’a été vérifiée.','Manus Studio uses the terminal. No official CLI for connecting Oscar has been verified.','Manus Studio gebruikt de terminal. Geen officiële CLI voor Oscar geverifieerd.'):
        data.platform!=='darwin'?L('L’ouverture sécurisée du terminal est disponible sur macOS uniquement.','Secure terminal launch is available on macOS only.','Beveiligd openen van de terminal is alleen beschikbaar op macOS.'):
        data.trustCheckFailed&&info?.found?L('Contrôle macOS indisponible. Aucun lancement.','macOS verification unavailable. Launch blocked.','macOS-controle niet beschikbaar. Start geblokkeerd.'):
        info?.blocked?L('Éditeur ou autorisation macOS non validés.','Publisher or macOS policy check failed.','Uitgever of macOS-controle niet bevestigd.'):
        info?.found!==true?L('Commande autonome absente des emplacements vérifiés.','Standalone command missing from the checked locations.','Geen afzonderlijke opdracht op de gecontroleerde locaties.'):
        valid?id==='muse'?L('Muse s’ouvre dans un dossier vide. Choisis la connexion par navigateur ou saisis /login dans Muse.','Muse opens in an empty folder. Choose browser sign-in or enter /login in Muse.','Muse opent in een lege map. Kies de browser of typ /login in Muse.'):
          L('gencode login ouvre l’autorisation par appareil. Valide-la toi-même auprès de Genspark.','gencode login starts device authorization. Approve it yourself with Genspark.','gencode login start de apparaatautorisatie. Bevestig zelf bij Genspark.'):
        L('Seul un exécutable autonome et vérifié peut être lancé.','Only verified standalone executables can be launched.','Alleen geverifieerde zelfstandige programma’s kunnen worden gestart.')
      const status=unlisted?L('CLI non confirmée','Unverified CLI','CLI niet bevestigd'):valid?
        L('Client vérifié · compte à connecter','Verified client · sign in required','Client gecontroleerd · aanmelden vereist'):
        data.trustCheckFailed&&info?.found?L('Connexion bloquée','Blocked','Geblokkeerd'):
        !info?.found?L('CLI non détectée','CLI not found','CLI niet gevonden'):info.blocked?L('Connexion bloquée','Blocked','Geblokkeerd'):signature(info)
      return '<section class="cliClient"><div class="row spread wrap"><h3>'+label+'</h3><span class="cliState '+(valid?'ok':'')+'">'+status+'</span></div>'+
        (app?'<small>'+appName+' · '+L('application détectée','app detected','app gevonden')+'</small>':'')+
        (id==='gencode'&&data.embedded?.found?'<small class="cliProblem">'+L('GenCode intégré à Genspark Super App','GenCode bundled with Genspark Super App','GenCode ingebouwd in Genspark Super App')+' · '+signature(data.embedded)+'</small>':'')+
        '<p id="cliInfo-'+id+'">'+why+'</p>'+
        (id==='muse'?'<details class="cliHelp"><summary>'+L('Approbations Muse Code','Muse Code approvals','Muse Code-goedkeuringen')+'</summary><small>'+
          L('Connexion interactive dans Terminal. Vérifie le dossier temporaire et le compte. Pour te connecter, refuse toute demande d’exécution inattendue. Le juge automatique est désactivé. Les règles existantes, la lecture et certaines écritures restent possibles. Oscar ne décide rien via MSP.',
            'Interactive sign-in in Terminal. Check the temporary folder and account. Reject unexpected tool requests. The automatic judge is disabled. Existing rules, reads and some writes may still apply. Oscar makes no MSP decisions.',
            'Interactieve aanmelding in Terminal. Controleer de tijdelijke map en het account. Weiger onverwachte opdrachten. Automatische beoordeling staat uit. Bestaande regels, lezen en bepaalde schrijfacties blijven mogelijk. Oscar beslist niets via MSP.')+'</small></details>':'')+
        '<div class="row wrap">'+
        btn('cliConnect',L('Connecter','Connect','Verbinden'),valid?'arrow':'lock',valid?'primary':'',id,(valid?'':'disabled ')+'aria-describedby="cliInfo-'+id+'"')+
        btn('cliDocs',L('Guide officiel','Official guide','Officiële gids'),'help','quiet',id)+
        (unlisted?btn('manusApi','API','chev','quiet'):btn('connect','API','chev','quiet',id==='muse'?'muse':'genspark'))+'</div></section>'
    }
    nativeModal('<small>'+L('Vérification locale uniquement. La connexion ouvre le client officiel dans Terminal, sans transmettre de projet.','Local check only. Connecting opens the official client in Terminal without sharing a project.','Alleen lokale controle. Verbinden opent de officiële client in Terminal zonder een project te delen.')+'</small>'+
      (x.data.trustCheckFailed?'<p role="status" class="cliProblem">'+L(
        'macOS n’a pas pu valider un outil système de référence. Les lancements sont bloqués. Cet échec seul ne prouve pas une modification des fichiers.',
        'macOS could not verify a reference system tool. Launches are blocked. This alone does not prove file tampering.',
        'macOS kon een systeemhulpmiddel niet controleren. Starten is geblokkeerd. Dit bewijst op zich geen bestandswijziging.')+'</p>':'')+
      list.map(row).join(''),actions())
  }
  async function checkNative(x){
    x.busy=true
    x.step='checking'
    nativeModal('<p role="status">'+L('Vérification des exécutables et des signatures…','Checking executables and signatures…','Programma’s en handtekeningen controleren…')+'</p>',close())
    try{
      x.data=await rpc('cliCheck',{localOnly:true})
      if(active(x))nativeCards(x)
    }catch{
      if(active(x))nativeModal('<p role="alert">'+L('Vérification locale impossible. Aucun client lancé.','Local checks failed. No client started.','Lokale controle mislukt. Geen client gestart.')+'</p>',actions())
    }finally{x.busy=false}
  }
  async function nativeAction(x,action,id){
    if(action==='cliRescan')return checkNative(x)
    if(x.step!=='home')return
    if(action==='cliDocs'&&['gencode','muse','manus'].includes(id))return rpc('helpLink',{id:'cli-'+id})
    if(x.data.trustCheckFailed||action!=='cliConnect'||!clients.includes(id)||x.data?.[id]?.canLogin!==true||!x.data[id].ref)return
    x.busy=true
    x.step='launch'
    nativeModal('<p role="status">'+L('Nouveau contrôle avant ouverture…','Checking again before opening…','Opnieuw controleren voor openen…')+'</p>',close())
    try{
      const answer=await rpc('cliLogin',{id,ref:x.data[id].ref,confirmed:true})
      if(!active(x))return
      if(answer?.opened!==true || answer.connected!==false)throw Error()
      const guide=id==='muse'?L('Dans Terminal, vérifie le dossier temporaire proposé. Choisis le navigateur ou saisis /login dans Muse Code.','In Terminal, check the temporary directory. Choose browser sign-in or enter /login in Muse Code.','Controleer de tijdelijke map in Terminal. Kies de browser of typ /login in Muse Code.'):
        L('Suis les instructions de gencode login dans Terminal et approuve l’appareil chez Genspark.','Follow gencode login in Terminal and approve the device with Genspark.','Volg gencode login in Terminal en bevestig het apparaat bij Genspark.')
      nativeModal('<h3>'+name(id)+'</h3><p>'+guide+'</p><small>'+L('Ouverture demandée. Oscar ne peut pas confirmer cette session. Elle ne sert pas aux missions automatiques. Utilise l’API pour participer à une mission.','Launch requested. Oscar cannot verify this session or use it for automatic missions. Use the API to join a mission.','Openen aangevraagd. Oscar kan deze sessie niet verifiëren of voor automatische opdrachten gebruiken. Gebruik hiervoor de API.')+'</small>',actions())
    }catch{
      if(active(x))nativeModal('<p role="alert">'+L('Ouverture refusée. Vérifie la signature et relance le contrôle local.','Launch denied. Verify the signature and run the local check again.','Openen geweigerd. Controleer de handtekening en herhaal de lokale controle.')+'</p>',actions())
    }finally{x.busy=false}
  }
  async function cliAct(action,value){
    if(action==='cliOpen'){
      cliClosed()
      if(native())return checkNative(state={busy:false,focus:value})
      return home(state={busy:false})
    }
    const x=state
    if(!x || !active(x) || x.busy)return
    if(native())return nativeAction(x,action,value)
    if(action==='cliBack'){
      discard(x.draft)
      x.draft=null
      return home(x)
    }
    x.busy=true
    try{
      if(action==='cliInspect' && x.step==='home'){
        x.data=await rpc('cliInspect',{localOnly:true})
        if(active(x))home(x)
      }else if(action==='cliPrepare' && x.step==='home' && clients.includes(value)){
        const d=await rpc('cliPrepare',{id:value,simulation:true})
        if(!active(x))return discard(d)
        if(d?.id!==value || d.usd!==0 || ![d.ref,d.login,d.command,d.prompt].every(s=>typeof s==='string' && s.trim())){
          discard(d)
          throw Error()
        }
        x.step='preview'
        x.draft=d
        review(d)
      }else if(action==='cliSimulate' && x.draft && confirmed()){
        const {id,ref}=x.draft
        x.draft=null
        const r=await rpc('cliSimulate',{ref,confirmedContent:true,confirmedCost:true})
        if(!active(x))return
        if(r?.connected!==false || typeof r.text!=='string')throw Error()
        x.step='done'
        show('<h3>'+name(id)+'</h3><pre role="status" dir="auto">'+e(r.text)+'</pre>',back()+close())
      }
    }catch{
      if(!active(x))return
      x.step='error'
      show('<p role="alert">'+L('Vérification impossible. La connexion reste bloquée.',
        'Check failed. Connection remains blocked.','Controle mislukt. Verbinding blijft geblokkeerd.')+'</p>',back()+close())
    }finally{x.busy=false}
  }
  return {cliAct,cliClosed}
})()
