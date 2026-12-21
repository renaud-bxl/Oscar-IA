'use strict'

// Nothing runs on startup. Inventory and simulation are separate choices.
const {gsAct,gsClosed,gsCard}=(()=>{
  let state
  const detect=()=>btn('gsDetect',L('Détecter','Detect','Detecteren'),'cpu')
  const connect=hint=>btn('gsConnect',L('Connecter','Connect','Verbinden'),'lock','','','disabled aria-describedby="'+hint+'"')
  const title=()=>L('Genspark · non connecté','Genspark · disconnected','Genspark · niet verbonden')
  const direction=()=>L('Connexion désactivée. Une app ouverte ne prouve ni les droits d’un agent ni la présence d’un modèle local. GenCode CLI est distinct.',
    'Connection disabled. An open app proves neither agent access nor a local model. GenCode CLI is separate.',
    'Verbinding uitgeschakeld. Een geopende app bewijst geen agentrechten of lokaal model. GenCode CLI staat apart.')
  const local=()=>L('Sur ce Mac, Oscar vérifie les applications Genspark et la présence des commandes gencode et gsk aux emplacements usuels. Aucun lancement, aucun accès au compte.',
    'Oscar checks Genspark apps and looks for gencode and gsk in common locations on this Mac. Nothing is launched. No account access.',
    'Oscar controleert Genspark-apps en zoekt gencode en gsk op standaardlocaties op deze Mac. Er wordt niets gestart. Geen accounttoegang.')
  const gsCard=()=>'<section class="sbCard panel row wrap" translate="no"><span class="tile">'+icon('graph',23)+
    '</span><div class="grow"><h3>'+title()+'</h3><small id="gsCardWhy">'+direction()+'</small></div>'+detect()+connect('gsCardWhy')+
    btn('gsOpen',L('Explorer','Explore','Verkennen'),'chev')+'</section>'
  const show=(body,buttons)=>modal(title(),'<div class="muBody" translate="no"><div class="muOffline">'+icon('lock',15)+
    L('Essai local · Aucun envoi ni débit.','Local demo · No transfer or charges.','Lokale demo · Geen verzending of kosten.')+
    '</div>'+body+'</div>',buttons,'muDialog')
  const cancel=()=>btn('close',L('Fermer','Close','Sluiten'),'','quiet')
  const back=()=>btn('gsBack',L('Retour','Back','Terug'),'','quiet')
  const discard=d=>{if(d?.ref)rpc('gsDiscard',{ref:d.ref}).catch(()=>{})}
  function gsClosed(){discard(state?.draft);state=null}
  function inventory(data){
    if(!data)return ''
    if(!data.supported)return '<small>'+L('Détection réservée à macOS.','Detection requires macOS.','Detectie vereist macOS.')+'</small>'
    const unknown=L('Indéterminé','Unknown','Onbekend'),missing=L('Non détecté','Not detected','Niet gevonden')
    const command=(name,value)=>'<div class="row spread wrap"><b>'+name+'</b><small>'+
      (value===true?L('Détecté','Detected','Gevonden'):value===false?missing:unknown)+'</small></div>'
    const embedded=L('GenCode intégré','Bundled GenCode','Ingebouwde GenCode')+
      (data.embedded===true?L(' · accès non vérifié',' · access unverified',' · toegang niet geverifieerd'):'')
    return '<fieldset role="status"><legend>macOS</legend>'+data.apps.map(app=>{
      const info=app.installed===null?unknown:!app.installed?missing:
        L('Installé','Installed','Geïnstalleerd')+' · '+(app.running===null?L('activité inconnue','activity unknown','activiteit onbekend'):
          app.running?L('en cours','running','actief'):L('activité non détectée','no activity detected','geen activiteit gedetecteerd'))
      return '<div class="row spread wrap"><b>'+e(app.name)+'</b><small>'+info+'</small></div>'
    }).join('')+command(embedded,data.embedded)+command('GenCode CLI · '+L('séparé','standalone','apart'),data.cli)+
      command('Genspark CLI · gsk',data.gsk)+'</fieldset>'
  }
  function detail(kind){
    return kind==='gencode'?L('GenCode peut consommer des crédits du compte hors quota gratuit. Tarif à vérifier. Aucune commande exécutée.',
      'GenCode may use account credits beyond the free quota. Rates need verification. No commands run.',
      'GenCode kan accounttegoed gebruiken buiten het gratis quotum. Controleer het tarief. Geen opdrachten uitgevoerd.'):
      L('Router utilise un portefeuille API séparé. Minimum de 1 crédit (0,002 USD) si le texte consomme des jetons. Prix du modèle à vérifier.',
        'Router uses a separate API wallet. At least 1 credit (0.002 USD) if tokens are used. Model prices need verification.',
        'Router gebruikt een aparte API-portemonnee. Minstens 1 krediet (0,002 USD) bij tokengebruik. Controleer de modelprijs.')
  }
  function remember(x){
    x.kind=$('#gsKind')?.value||'gencode'
    x.sample=$('#gsSample')?.value||'studio'
  }
  function home(x){
    x.step='home'
    show('<h3>'+L('Applications sur ce Mac','Apps on this Mac','Apps op deze Mac')+'</h3>'+
      '<small>'+local()+'</small><div class="row wrap">'+detect()+connect('gsWhy')+'</div>'+
      '<p id="gsWhy">'+direction()+'</p>'+inventory(x.info)+
      '<h3>'+L('Simulation indépendante','Separate simulation','Afzonderlijke simulatie')+'</h3>'+
      '<div class="muFields"><label>'+L('Interface simulée','Mock interface','Gesimuleerde interface')+
      '<select id="gsKind"><option value="gencode">GenCode CLI</option><option value="router">Router · API</option></select></label>'+
      '<label>'+L('Exemple fictif','Fictional example','Fictief voorbeeld')+
      '<select id="gsSample"><option value="studio">Studio</option><option value="palette">Palette</option></select></label></div>'+
      '<small id="gsDetail">'+detail(x.kind)+'</small>'+
      '<small>'+L('Aucun projet, fichier, historique ou souvenir ne sera lu.',
        'No project, file, history or memory will be read.',
        'Geen toegang tot projecten, bestanden, geschiedenis of herinneringen.')+'</small>',
      cancel()+btn('gsPreview',L('Voir le contenu et le coût','Review content and cost','Inhoud en kosten bekijken'),'chev','primary'))
    $('#gsKind').value=x.kind
    $('#gsSample').value=x.sample
  }
  function review(d){
    const router=d.kind==='router'
    const check=(id,label)=>'<label class="muCheck"><input type="checkbox" autocomplete="off" required id="'+id+'">'+label+'</label>'
    show('<h3>'+(router?'Genspark Router':'GenCode CLI')+'</h3><pre>'+e(JSON.stringify(d.request,null,2))+'</pre>'+
      '<div class="muQuote"><b>'+L('Simulation uniquement','Simulation only','Alleen simulatie')+'</b><strong>0 USD</strong></div>'+
      '<b>'+L('Coût réel indéterminé · appel bloqué','Live cost unknown · request blocked','Kosten onbekend · aanvraag geblokkeerd')+'</b>'+
      '<small>'+detail(d.kind)+'</small>'+
      check('gsContent',L('Je valide cet exemple fictif.','I approve this fictional example.','Ik bevestig dit fictieve voorbeeld.'))+
      check('gsCost',L('Je confirme uniquement la simulation à 0 USD.','I approve only the 0 USD demo.','Ik bevestig alleen de simulatie van 0 USD.')),
      back()+btn('gsCommit',router?L('Simuler','Simulate','Simuleren'):
        L('Simuler la connexion','Simulate connection','Verbinding simuleren'),'play','primary','','disabled'))
  }
  const approved=()=>$('#gsContent')?.checked===true&&$('#gsCost')?.checked===true
  document.addEventListener('change',ev=>{
    if(state?.step==='home'&&ev.target.id==='gsKind'){
      $('#gsDetail').textContent=detail(ev.target.value)
      return
    }
    if(!state?.draft||!['gsContent','gsCost'].includes(ev.target.id))return
    const button=$('[data-do=gsCommit]')
    if(button)button.disabled=!approved()||state.busy
  })
  async function gsAct(action){
    if(action==='gsOpen'||action==='gsDetect'&&!dialog.open){
      gsClosed()
      state={kind:'gencode',sample:'studio'}
      home(state)
      if(action==='gsOpen')return
    }
    const x=state
    if(!x||!dialog.open||x.busy)return
    const current=()=>x===state&&dialog.open
    x.busy=true
    try{
      if(action==='gsBack'){discard(x.draft);x.draft=null;return home(x)}
      if(action==='gsDetect'&&x.step==='home'){
        remember(x)
        show('<p role="status">'+L('Détection sur ce Mac…','Checking this Mac…','Deze Mac controleren…')+'</p>',cancel())
        x.info=await rpc('gsInspect',{localOnly:true})
        if(current())home(x)
      }else if(action==='gsPreview'&&x.step==='home'){
        remember(x)
        if(!['gencode','router'].includes(x.kind)||!['studio','palette'].includes(x.sample))return
        const d=await rpc(action,{simulation:true,kind:x.kind,sample:x.sample})
        if(!current())return discard(d)
        if(d?.kind!==x.kind||!d.ref||d.usd!==0||d.estimate!==null){discard(d);throw Error()}
        x.step='review'
        x.draft=d
        review(d)
      }else if(action==='gsCommit'&&x.step==='review'&&x.draft&&approved()){
        const {ref}=x.draft
        x.draft=null
        x.step='result'
        const result=await rpc(action,{ref,confirmedContent:true,confirmedCost:true})
        if(current())show('<b>'+L('Simulation terminée · aucune connexion réelle','Simulation complete · no live connection',
          'Simulatie voltooid · geen echte verbinding')+'</b><pre>'+e(result.text)+'</pre>',back()+cancel())
      }
    }catch{
      if(current()){
        discard(x.draft);x.draft=null;home(x)
        throw Error(L('Opération locale interrompue. Réessaie depuis cet écran.','Local operation interrupted. Try again here.','Lokale bewerking onderbroken. Probeer het hier opnieuw.'))
      }
    }finally{x.busy=false}
  }
  return {gsAct,gsClosed,gsCard}
})()
