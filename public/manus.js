'use strict'

// Local demo and explicit standalone API tasks. Never use a project context here.
const {manusCard,manusAct,manusClosed}=(()=>{
  let step=null,session=null
  const t=(fr,en,nl)=>typeof L==='function'?L(fr,en,nl):fr
  const native=()=>typeof window!=='undefined' && !!(window.oscarNative||window.oscarDesktop) &&
    !(typeof base!=='undefined' && base?.simulation)
  const controls=()=>btn('cliOpen','CLI','cpu','','manus')+(native()?btn('manusApi','API','key'):'')
  const prompt='Propose trois plans pour filmer une maquette de phare en papier, du crépuscule à la nuit.'
  const payload={message:{content:[{type:'text',text:prompt,visibility:'visible'}]}}
  const title='Manus · Tâche fictive'
  const close=()=>btn('close',t('Fermer','Close','Sluiten'),'','quiet')
  function manusCard(){
    return '<section class="sbCard panel row wrap" translate="no"><span class="tile">'+icon('graph',23)+
      '</span><div class="grow"><h3>Manus</h3><small>'+
      t('Confie une tâche indépendante et consulte sa réponse à la demande.','Send a standalone task and check its reply on demand.','Verstuur een losse taak en bekijk het antwoord op aanvraag.')+
      '</small></div>'+controls()+btn('manusOpen',t('Simuler','Simulate','Simuleren'),'chev')+'</section>'
  }
  function show(body,action){
    modal(title,'<div class="muBody" translate="no"><div class="muOffline">'+icon('lock',15)+
      'Connexion réelle bloquée. Aucun envoi, aucun débit.</div>'+body+'</div>',close()+action,'muDialog')
  }
  function manusClosed(){
    if(session?.ref)rpc('manusApi',{op:'discard',ref:session.ref}).catch(()=>{})
    if(session?.verifying)rpc('manusApi',{op:'disconnect'}).catch(()=>{})
    session=null
    step=null
  }
  function confirmed(){
    return step==='preview' && dialog.open && $('#manusContent')?.checked===true && $('#manusCost')?.checked===true
  }
  document.addEventListener('change',ev=>{
    if(session?.ref&&['manusApiContent','manusApiCost'].includes(ev.target.id)){
      const send=$('[data-do=manusApiSend]')
      if(send)send.disabled=!approved()||session.busy
      return
    }
    if(step!=='preview' || !['manusContent','manusCost'].includes(ev.target.id))return
    const button=$('[data-do=manusCreate]')
    if(button)button.disabled=!confirmed()
  })
  function manusAct(action){
    if(action==='manusOpen'){
      manusClosed()
      step='preview'
      return show('<h3>Aperçu de la consigne</h3><p>'+e(prompt)+'</p>'+
        '<pre dir="ltr">POST /v2/task.create\n'+e(JSON.stringify(payload,null,2))+'</pre>'+
        '<div class="muQuote"><b>Simulation locale</b><strong>0 USD</strong></div>'+
        '<p>La consommation réelle de crédits Manus est inconnue. Aucune tâche réelle ne peut être lancée.</p>'+
        '<label class="muCheck"><input type="checkbox" id="manusContent">Je valide ce contenu fictif.</label>'+
        '<label class="muCheck"><input type="checkbox" id="manusCost">Je confirme le coût local de 0 USD.</label>',
        controls()+btn('manusCreate','Simuler la création','play','primary','','disabled'))
    }
    if(native() && action.startsWith('manusApi'))return live(action)
    if(!dialog.open)return
    if(action==='manusCreate' && confirmed()){
      step='created'
      return show('<h3 role="status">Tâche fictive créée</h3><p>Le suivi se fait à votre demande. Voici les deux lectures simulées pour vérifier les messages et les tâches en arrière-plan.</p>'+
        '<pre dir="ltr">GET /v2/task.listMessages?task_id=demo-phare\nGET /v2/task.detail?task_id=demo-phare</pre>',
        btn('manusCheck','Consulter le résultat fictif','chev','primary'))
    }
    if(action==='manusCheck' && step==='created'){
      step='done'
      show('<h3 role="status">Résultat fictif · Le phare en papier</h3>'+
        '<ol><li>Plan large au crépuscule. La silhouette du phare découpe le ciel violet.</li>'+
        '<li>Travelling sur les plis du papier. Une lumière chaude apparaît derrière les fenêtres.</li>'+
        '<li>Gros plan de nuit. Le faisceau balaie une mer de carton bleu.</li></ol>'+
        '<small>Simulation terminée. Aucune tâche en arrière-plan.</small>',btn('manusOpen','Revoir la consigne','chev'))
    }
  }
  function render(body,actions=''){
    modal('Manus · API','<div class="muBody" translate="no">'+body+'</div>',close()+actions,'muDialog')
  }
  const disconnect=()=>btn('manusApiDisconnect',t('Déconnecter','Disconnect','Verbinding verbreken'),'','quiet')
  const risk=()=>'<p class="notice">'+t(
    'Manus peut agir en ligne, conserver la tâche et débiter des crédits. Les connecteurs par défaut sont désactivés. D’autres outils et compétences du compte peuvent rester actifs.',
    'Manus can act online, retain the task and charge credits. Default connectors are disabled. Other tools and account skills may remain active.',
    'Manus kan online handelen, de taak bewaren en credits verbruiken. Standaardconnectoren staan uit. Andere tools en accountvaardigheden kunnen actief blijven.')+'</p>'
  function entry(){
    render('<p>'+t('Lance une tâche indépendante avec ton compte Manus. Oscar ne joint ni notes, ni fichiers, ni accès à ton ordinateur.',
      'Start a standalone job with your Manus account. Oscar attaches no notes, files or access to your computer.',
      'Start een losse taak met je Manus-account. Oscar stuurt geen notities, bestanden of toegang tot je computer mee.')+
      '</p><label>'+t('Clé API Manus','Manus API key','Manus-API-sleutel')+
      '<input type="password" autocomplete="off" spellcheck="false" autocorrect="off" autocapitalize="off" id="manusKey" maxlength="1024"></label><small>'+
      t('La vérification consulte ton profil Manus sans créer de tâche. Oscar ignore les données du profil et conserve la clé en mémoire une heure au maximum.',
      'Checking the key reads your Manus profile without creating a task. Oscar discards the profile and keeps the key in memory for up to one hour.',
      'De controle leest je Manus-profiel zonder een taak te starten. Oscar bewaart geen profielgegevens en houdt de sleutel maximaal een uur in het geheugen.')+
      '</small>',btn('manusApiVerify',t('Vérifier la clé','Check key','Sleutel controleren'),'key','primary'))
  }
  function compose(text=''){
    render('<div class="muOffline">'+t('Clé API vérifiée · tâche indépendante','API key verified · standalone task','API-sleutel gecontroleerd · losse taak')+
      '</div><label>'+t('Consigne à envoyer à Manus','Prompt to send to Manus','Opdracht voor Manus')+
      '<textarea id="manusText" rows="6" maxlength="4000" autocomplete="off" spellcheck="false">'+e(text)+'</textarea></label><small>'+
      t('Seul ce texte sera transmis. Aucune note ni pièce jointe. Retire toute information confidentielle.','Only this text will be sent. No notes or files. Remove confidential information.','Alleen deze tekst wordt verstuurd. Geen notities of bijlagen. Verwijder vertrouwelijke informatie.')+
      '</small>'+risk(),disconnect()+btn('manusApiPreview',t('Vérifier la consigne','Review prompt','Opdracht controleren'),'chev','primary'))
  }
  const approved=()=>!!session?.ref && $('#manusApiContent')?.checked===true && $('#manusApiCost')?.checked===true
  function review(x){
    const accept=(id,label)=>'<label class="muCheck"><input type="checkbox" id="manusApi'+id+'">'+label+'</label>'
    render('<h3>'+t('Tâche privée dans le cloud Manus','Private task in the Manus cloud','Privétaak in de Manus-cloud')+
      '</h3><pre dir="auto"><bdi>'+e(x.text)+'</bdi></pre>'+risk()+
      accept('Content',t('Je confirme l’envoi de ce texte à Manus.','I approve sending this text to Manus.','Ik bevestig deze tekst naar Manus te sturen.'))+
      accept('Cost',t('J’accepte les actions en ligne et un coût en crédits inconnu.','I accept online actions and an unknown credit cost.','Ik aanvaard online acties en onbekende kosten in credits.'))+
      '<small>'+t('Aperçu valable 5 minutes.','Preview valid for 5 minutes.','Voorbeeld 5 minuten geldig.')+'</small>',
      btn('manusApiEdit',t('Modifier','Edit','Wijzigen'))+btn('manusApiSend',t('Envoyer à Manus','Send to Manus','Naar Manus sturen'),'play','primary','','disabled'))
  }
  function track(page){
    const states={
      unknown:t('Tâche créée','Task created','Taak aangemaakt'),running:t('En cours','Running','Bezig'),
      waiting:t('Intervention requise dans Manus','Action required in Manus','Actie nodig in Manus'),
      error:t('Échec dans Manus','Failed in Manus','Mislukt in Manus'),
      stopped:t('Exécution terminée ou arrêtée','Task finished or stopped','Taak voltooid of gestopt')
    }
    const label=page?states[page.state]:t('Tâche créée · suivi manuel','Task created · manual updates','Taak aangemaakt · handmatige opvolging')
    render('<h3 role="status">'+label+'</h3>'+
      (page?.messages||[]).map(text=>'<pre dir="auto"><bdi>'+e(text)+'</bdi></pre>').join('')+
      '<small>'+t('Oscar ne lit que les réponses texte, sur demande. Fermer cette fenêtre ou se déconnecter ne met pas fin à la tâche distante.',
      'Oscar reads text replies only on request. Closing this window or disconnecting does not stop the remote task.',
      'Oscar leest tekstantwoorden alleen op aanvraag. Sluiten of afmelden stopt de externe taak niet.')+'</small>',
      disconnect()+btn('manusApiForget',t('Quitter le suivi','Stop tracking','Opvolging stoppen'))+
      btn('manusApiRead',page?.more?t('Page suivante','Next page','Volgende pagina'):t('Consulter le résultat','Check result','Resultaat bekijken'),'refresh','primary'))
  }
  function problem(code){
    const descriptions={
      auth:t('Clé non vérifiée ou session expirée. Vérifie la clé et la connexion.','Key unverified or session expired. Check your key and connection.','Sleutel niet geverifieerd of sessie verlopen. Controleer je sleutel en verbinding.'),
      approval:t('Aperçu expiré ou non confirmé. Recommence la vérification.','Preview expired or not approved. Review the prompt again.','Voorbeeld verlopen of niet bevestigd. Controleer je opdracht opnieuw.'),
      text:t('Saisis entre 1 et 4 000 caractères sans identifiants confidentiels.','Enter 1 to 4,000 characters with no credentials.','Voer 1 tot 4.000 tekens in zonder geheime gegevens.'),
      uncertain:t('Envoi non confirmé. Vérifie dans Manus avant de recommencer pour éviter une seconde facturation.','Delivery unconfirmed. Check Manus before trying again to prevent duplicate charges.','Verzending niet bevestigd. Controleer eerst Manus om dubbele kosten te voorkomen.'),
      read:t('Lecture indisponible. Vérifie la tâche dans Manus.','Results unavailable. Check your task in Manus.','Resultaat niet beschikbaar. Controleer de taak in Manus.')
    }
    const text=descriptions[code]||t('Opération indisponible.','Action unavailable.','Actie niet beschikbaar.')
    render('<p role="alert">'+text+'</p>',disconnect()+btn('manusApi',t('Retour','Back','Terug')))
  }
  async function live(a){
    if(a==='manusApi'){
      manusClosed()
      session={}
      render('<p role="status">'+t('Ouverture…','Opening…','Openen…')+'</p>')
    }
    const x=session
    if(!x||!dialog.open||x.busy)return
    const active=()=>session===x&&dialog.open
    const api=(op,d={})=>rpc('manusApi',{op,...d})
    if(a==='manusApiForget'){
      x.forget=true
      return render('<p>'+t('La tâche restera sur Manus et pourra continuer à consommer des crédits. Oscar oubliera son suivi.','The task remains on Manus and may keep using credits. Oscar will stop tracking it.','De taak blijft in Manus en kan verder credits verbruiken. Oscar stopt de opvolging.')+'</p>',
        btn('manusApi',t('Retour','Back','Terug'))+btn('manusApiConfirmForget',t('Oublier le suivi','Forget task','Opvolging vergeten'),'','danger'))
    }
    x.busy=true
    try{
      let response
      if(a==='manusApi')response=await api('status')
      else if(a==='manusApiVerify'){
        const input=$('#manusKey')
        if(!input)return
        const key=input.value.trim()
        input.value=''
        x.verifying=true
        response=await api('verify',{key})
        x.verifying=false
      }else if(a==='manusApiPreview'){
        const prompt=$('#manusText')?.value
        if(!prompt?.trim())return $('#manusText')?.focus()
        response=await api('preview',{prompt})
      }else if(a==='manusApiEdit' && x.ref){
        const {ref,text}=x
        x.ref=x.text=null
        await api('discard',{ref})
        if(active())compose(text)
        return
      }else if(a==='manusApiSend' && approved()){
        const ref=x.ref
        x.ref=x.text=null
        render('<p role="status">'+t('Envoi à Manus…','Sending to Manus…','Versturen naar Manus…')+'</p>')
        response=await api('send',{ref,content:true,cost:true})
      }else if(a==='manusApiRead')response=await api('read')
      else if(a==='manusApiConfirmForget' && x.forget)response=await api('forget',{confirmed:true})
      else if(a==='manusApiDisconnect')response=await api('disconnect')
      else return
      if(!active()){
        if(response?.ref)api('discard',{ref:response.ref}).catch(()=>{})
        return
      }
      if(!response?.ok)return problem(response?.error)
      if(a==='manusApiPreview'){
        x.ref=response.ref;x.text=response.text
        return review(x)
      }
      if(a==='manusApiRead')return track(response)
      if(response.tracking)return track()
      if(response.connected)return compose()
      entry()
    }catch{
      if(active())problem(a==='manusApiSend'?'uncertain':'invalid')
    }finally{x.busy=false}
  }
  return {manusCard,manusAct,manusClosed}
})()
