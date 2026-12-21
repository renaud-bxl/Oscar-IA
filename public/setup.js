'use strict'
// Team preferences contain IDs only. Secret storage is opt-in and handled by the native host.
function available(t){
  const m=agent(t.id)?.modes.find(x=>x.id===t.mode)
  return m?.ready&&(m.id!=='local'||m.models.includes(t.model))
}
function accountOf(a){return a?.modes.find(m=>m.account)}
function connectionModes(a){
  return a.modes.filter(m=>m.id!=='relay'&&(m.account||m.id!=='cli'||m.installed!==false))
    .sort((x,y)=>Number(!!y.account)-Number(!!x.account))
}
function providerName(a){
  if(a.id==='openai')return 'ChatGPT · OpenAI'
  if(a.id==='mistral'&&a.desktopName==='Vibe')return 'Mistral · Vibe'
  return a.name
}
function clientLabel(m){
  if(!m.installed)return L('Connecteur manquant','Client needed','Client ontbreekt')
  return L('À tester dans Oscar','Test in Oscar','Test in Oscar')
}
function modeName(m){
  if(m.account)return m.name+' · '+L('sans clé à saisir','no key to enter','geen sleutel invoeren')
  if(m.id==='api')return L('Clé API','API key','API-sleutel')
  if(m.id==='cli'&&m.name==='Claude Code')return 'Claude Code · API'
  return m.name
}
function accountInfo(a,m){
  const found=a.desktop?e(a.desktopName||a.name)+' · '+L('application détectée','app detected','app gevonden'):e(providerName(a))
  const detail=m.installed
    ? L('Oscar lance cet agent en arrière-plan avec sa propre connexion. Les consignes et les réponses passent directement par Oscar.','Oscar runs this agent in the background using its own sign-in. Prompts and replies flow directly through Oscar.','Oscar start deze agent op de achtergrond met zijn eigen aanmelding. Opdrachten en antwoorden lopen rechtstreeks via Oscar.')
    : a.id==='mistral'
      ? L('Vibe et le connecteur Vibe ACP sont deux programmes distincts. Pour utiliser ton compte dans Oscar, installe Vibe ACP sur macOS ou Linux et connecte ton compte Mistral.','Vibe and the Vibe ACP client are separate programs. To use your account in Oscar, install Vibe ACP on macOS or Linux and sign in to Mistral.','Vibe en de Vibe ACP-client zijn aparte programma’s. Installeer Vibe ACP op macOS of Linux en meld je aan bij Mistral om je account in Oscar te gebruiken.')
      : L('Pour travailler directement dans Oscar, installe ce client officiel et connecte ton compte.','To work directly in Oscar, install this official client and sign in.','Installeer deze officiële client en meld je aan om rechtstreeks in Oscar te werken.')
  return '<div class="agentInfo"><small>'+found+'</small><b>'+icon(m.installed?'check':'help',17)+e(m.name)+' · '+(m.installed?L('installé','installed','geïnstalleerd'):L('à installer','install required','installeren'))+'</b><p>'+detail+'</p></div>'
}
// One target per provider. An available API or a desktop icon never qualifies
// on its own. Local models must already be in the running engine's inventory.
function quickTarget(a){
  const account=accountOf(a)
  const m=account?.ready?account:a.modes.find(x=>x.id==='local'&&x.ready)
  if(!m)return
  const valid=model=>typeof model==='string'&&model.length<=180&&model.trim()===model&&
    !!model&&!/^-|[\x00-\x1f]/.test(model)&&m.models?.includes(model)
  const preferred=base.settings?.defaults?.find(t=>t.id===a.id&&t.mode===m.id)?.model
  const model=valid(preferred)?preferred:m.defaultModel
  if(!valid(model))return
  return {a,m,entry:{id:a.id,mode:m.id,model}}
}
function quickTargets(){
  return ai.map(quickTarget).filter(Boolean)
}
function accountCandidates(s){
  // Never silently change a selected API, model or existing connection.
  return quickTargets().filter(({a})=>!s.team.some(t=>t.id===a.id)).slice(0,Math.max(0,6-s.team.length))
}
function localTestNote(targets){
  const names=targets.filter(({m})=>m.id==='local').map(({a,entry})=>a.name+' · '+entry.model)
  if(!names.length)return ''
  return '<small>'+L('Le test peut charger ces modèles locaux','The test may load these local models','De test kan deze lokale modellen laden')+' — '+e(names.join(', '))+'</small>'
}
function connectionStatus(a,chosen,s){
  if(chosen)return !available(chosen)?L('Reconnecter','Reconnect','Opnieuw verbinden'):
    (a.modes.find(x=>x.id===chosen.mode)?.account?accountOf(a).name:chosen.model)
  const m=accountOf(a),target=quickTarget(a)
  if(target&&tested.has([a.id,target.m.id,target.entry.model].join('|')))return L('Connexion vérifiée','Connection verified','Verbinding gecontroleerd')
  if(s.failed?.has(a.id))return target?.m.id==='local'?L('Modèle à vérifier','Check local model','Controleer lokaal model'):L('Connexion à vérifier','Check sign-in','Aanmelding nakijken')
  if(m?.ready)return m.name+' · '+L('à tester','test','testen')
  if(ready(a))return L('Détecté · tester','Detected · test','Gevonden · testen')
  if(m&&a.desktop)return clientLabel(m)
  if(a.id==='oscar')return L('Sur cet ordinateur','On this computer','Op deze computer')
  return a.modes[0].id==='local'?L('Serveur local','Local server','Lokale server'):m?m.name:L('Clé API','API key','API-sleutel')
}
let setup
const tested=new Set()
function wizard(id,project,step=1){
  setup={folder:base.base,team:structuredClone(base.settings?.defaults||[]),lang:language,step:id?3:step,id}
  if(project)Object.assign(setup,{step:3,projectId:project.id,projectBrief:project.brief,team:structuredClone(project.team)})
  setupScreen()
}
function setupScreen(){
  const s=setup
  const w=(key,text,cl='',val='',attrs='')=>'<button type="button" class="'+cl+'" data-w="'+key+'" data-arg="'+e(val)+'" '+attrs+'>'+text+'</button>'
  const next=(text,action='next')=>w(action,text+icon('arrow',16),'primary')
  const back=w('back',L('Retour','Back','Terug'),'quiet')
  const title=s.projectId?L('Équipe du projet','Project team','Projectteam'):L('Assistant de démarrage','Setup assistant','Starthulp')
  const later=w('later',L('Plus tard','Later','Later'),'quiet')
  const browse=w('browse',icon('folder')+L('Choisir','Choose','Kiezen'))
  let body='',footer=''
  if(s.step===1){
    body='<div class="welcome"><img src="logo.svg" alt=""><h1>'+L('Bienvenue dans Oscar IA','Welcome to Oscar IA','Welkom bij Oscar IA')+'</h1><p>'+L('Trois étapes pour préparer ton premier projet.','Three steps to prepare your first project.','Drie stappen om je eerste project voor te bereiden.')+'</p></div>'+
      '<div class="languages">'+[['fr','Français'],['nl','Nederlands'],['en','English']].map(([key,label])=>w('lang',label+(s.lang===key?icon('check',16):''),s.lang===key?'chosen':'',key)).join('')+'</div>'+
      '<div class="setInfo">'+icon('cpu',20)+'<div><b>'+e(hw?.cpu||L('Cet ordinateur','This computer','Deze computer'))+(hw?' · '+Math.round(hw.ram)+' GB':'')+'</b><small>'+(hw?.external?.length&&!hw.models.length?localCount():L('Modèles locaux détectés','Local models detected','Lokale modellen gevonden')+' · '+(hw?hw.models.length+(hw.partial?L(' · analyse partielle',' · partial scan',' · gedeeltelijke scan'):''):'…'))+'</small></div></div>'
    body+=quickOffer()
    footer=w('demo',L('Découvrir sans clé','Try without a key','Proberen zonder sleutel'),'quiet')+next(L('Commencer','Get started','Starten'))
  }else if(s.step===2){
    body='<h2>'+L('Où enregistrer tes projets ?','Where should projects be saved?','Waar wil je projecten opslaan?')+'</h2><p>'+L('Oscar créera un sous-dossier par projet. Tu pourras choisir un autre emplacement à chaque création.','Oscar creates a folder for each project. You can choose a different location each time.','Oscar maakt een map voor elk project. Je kunt telkens een andere locatie kiezen.')+'</p>'+
      '<label>'+L('Dossier par défaut','Default folder','Standaardmap')+'<div class="row"><input id="setupRoot" value="'+e(s.folder)+'">'+browse+'</div></label>'+
      '<div class="setInfo">'+icon('lock')+'<small>'+L('Les fichiers du dossier restent sur ton ordinateur. Seuls le brief, les notes que tu partages et les résultats de la mission sont transmis aux IA choisies.','Folder files stay on your computer. Only your brief, shared notes and mission results go to the AI services you select.','De bestanden blijven op je computer. Alleen je opdracht, gedeelde notities en resultaten gaan naar de gekozen AI-diensten.')+'</small></div>'
    footer=back+next(L('Choisir mes IA','Choose AI services','AI-diensten kiezen'))
  }else if(!s.id){
    const missing=s.team.filter(t=>!available(t))
    const candidates=accountCandidates(s)
    const local=candidates.find(({m})=>m.id==='local')?.a
    const desktop=ai.filter(a=>a.desktop&&accountOf(a))
    const detected=desktop.map(a=>a.desktopName||a.name).join(' · ')
    const count=candidates.length
    body='<h2>'+(s.projectId?e(p.name):L('Compose ton équipe par défaut','Build your default team','Stel je standaardteam samen'))+'</h2><p>'+L('Choisis deux IA pour la relecture ou un seul modèle local. Oscar coordonne les échanges dans le projet.','Choose two AI services for review or one local model. Oscar coordinates the conversation inside the project.','Kies twee AI-diensten voor controle of één lokaal model. Oscar coördineert alle gesprekken in het project.')+'</p>'+
      (missing.some(t=>t.id==='muse'&&!agent(t.id))?museTeamNotice(s.team)+w('removeMuse',L('Retirer Muse de la sélection','Remove Muse from selection','Muse uit selectie verwijderen')):'')+
      (missing.length?'<div class="notice">'+L('À reconnecter','Reconnect','Opnieuw verbinden')+' · '+missing.map(t=>e(agent(t.id)?.name||t.id)).join(', ')+'</div>':'')+
      (desktop.length||count?'<div class="agentInfo">'+
        (detected?'<small>'+L('Applications détectées','Apps detected','Gevonden apps')+' · '+e(detected)+'</small>':'')+
        (count?'<div class="row spread wrap"><b>'+L('Sans clé à saisir','No key to enter','Geen sleutel invoeren')+'</b>'+w('testAccounts',L('Tester et ajouter','Test and add','Testen en toevoegen')+' ('+count+')','primary')+'</div><small>'+e(candidates.map(({a,m})=>m.account?m.name:a.name).join(' · '))+'</small>'+localTestNote(candidates)+'<small>'+L('Un message de test par agent, sans données de projet. Frais ou quotas possibles. Seuls les agents qui répondent seront ajoutés.','One test per agent, with no project data. Quotas or charges may apply. Only agents that respond will be added.','Eén test per agent, zonder projectgegevens. Kosten of quota kunnen gelden. Alleen agenten die antwoorden worden toegevoegd.')+'</small>':'')+
        '<div id="setResult" role="status">'+e(s.report||'')+'</div></div>':'')+
      (!s.team.length&&local?w('choose',icon('cpu')+L('Utiliser un modèle déjà disponible','Use an available local model','Een beschikbaar lokaal model gebruiken')+' · '+e(local.name),'',local.id):'')+
      '<div class="setGrid">'+[...ai].sort((a,b)=>Number(!!accountOf(b)?.ready)-Number(!!accountOf(a)?.ready)||Number(b.desktop)-Number(a.desktop)).map(a=>{
        const chosen=s.team.find(x=>x.id===a.id)
        return w('choose',avatar(a.id)+'<div class="grow"><b>'+e(providerName(a))+'</b><small>'+e(connectionStatus(a,chosen,s))+'</small></div>'+icon(chosen?'check':'chev',16),'pick '+(chosen?'chosen':''),a.id)
      }).join('')+'</div><div class="row spread"><small>'+L('Sélection','Selected','Geselecteerd')+' · '+s.team.length+'/6</small>'+w('again',icon('refresh')+L('Actualiser','Refresh','Vernieuwen'),'quiet')+'</div>'
    footer=(s.projectId?w('cancel',L('Annuler','Cancel','Annuleren'),'quiet'):back)+(s.team.length||s.projectId?next(L('Enregistrer','Save','Opslaan'),'finish'):later)
  }else{
    const a=agent(s.id),entry=s.team.find(t=>t.id===s.id)
    const modes=connectionModes(a)
    const m=modes.find(x=>x.id===s.mode)||chooseMode(a,entry&&available(entry)?entry:null)
    s.mode=m.id
    const account=!!m.account,local=m.id==='local',builtin=a.id==='oscar',key=a.keyEnv&&!account
    const model=s.model??(entry?.mode===m.id?entry.model:null)??(lastTestedModel(a,m)||m.defaultModel)
    const short={api:L('Clé API','API key','API-sleutel'),local:L('Modèle local','Local model','Lokaal model')}
    const details=m.id==='api'?L('Les appels API peuvent être facturés séparément de ton abonnement. Ta clé est temporaire par défaut.','API usage may be billed separately from your subscription. Keys are temporary by default.','API-gebruik kan los van je abonnement worden aangerekend. Sleutels zijn standaard tijdelijk.'):
      builtin&&!hw?.active?L('Sélectionne un modèle GGUF de confiance. Oscar utilise llama.cpp pour le faire fonctionner sur ton ordinateur.','Choose a trusted GGUF model. Oscar uses llama.cpp to run it on this computer.','Kies een vertrouwd GGUF-model. Oscar gebruikt llama.cpp om het op deze computer uit te voeren.'):tr(m.detail)
    body='<div class="row">'+avatar(a.id)+'<h2>'+e(providerName(a))+'</h2></div>'+
      (modes.length>1?'<div class="languages">'+modes.map(x=>w('mode',x.account?L('Dans Oscar','In Oscar','In Oscar'):e(short[x.id]||modeName(x)),x.id===m.id?'chosen':'',x.id,'aria-pressed="'+(x.id===m.id)+'"')).join('')+'</div>':'')
    if(account){
      body+=accountInfo(a,m)
      if(m.canInstall&&(window.oscarNative||window.oscarDesktop)){
        body+='<details><summary>'+L('Installer Vibe ACP dans Oscar','Install Vibe ACP in Oscar','Vibe ACP in Oscar installeren')+'</summary><p>'+
          L('Oscar utilise uv pour télécharger mistral-vibe et ses dépendances depuis PyPI dans son propre dossier. Une connexion à ton compte Mistral peut ensuite être nécessaire.','Oscar uses uv to download mistral-vibe and its dependencies from PyPI into its own folder. You may then need to sign in to Mistral.','Oscar gebruikt uv om mistral-vibe en afhankelijkheden van PyPI in een eigen map te downloaden. Mogelijk moet je je daarna bij Mistral aanmelden.')+'</p>'+
          w('installVibe',L('Télécharger et installer','Download and install','Downloaden en installeren'),'primary')+'</details>'
      }
      if(m.ready){
        if(m.models.length>1||model!==m.defaultModel)body+='<details><summary>'+L('Choisir le modèle','Choose model','Model kiezen')+'</summary><label>'+L('Modèle','Model','Model')+'<input id="wizardModel" list="wizardOptions" value="'+e(model)+'"><datalist id="wizardOptions">'+m.models.map(x=>'<option value="'+e(x)+'"></option>').join('')+'</datalist></label></details>'
        body+='<small>'+L('Teste la connexion avec un court message sans données de projet. Ton compte peut utiliser du quota ou des crédits.','Test the connection with a short message and no project data. Your account may use quota or credits.','Test de verbinding met een kort bericht zonder projectgegevens. Dit kan quota of tegoed verbruiken.')+'</small>'
      }
      body+='<div class="row wrap">'+(m.ready&&canSignIn(a.id)?w('authorize',L('Se connecter','Sign in','Aanmelden')):'')+w('again',icon('refresh')+L('Actualiser','Refresh','Vernieuwen'),'quiet')+w('docs',L('Guide de connexion','Connection guide','Verbindingshulp')+icon('arrow',14),'quiet','agent-'+a.id)+'</div>'
    }else{
      body+='<p>'+e(details)+'</p>'
      if(key){
        body+='<label>'+L('Clé','Key','Sleutel')+' · '+e(a.keyEnv)+'<input type="password" id="wizardKey" autocomplete="off" placeholder="'+(m.ready?L('Facultatif · conserver la configuration','Optional · keep current settings','Optioneel · huidige instellingen behouden'):L('Coller la clé ici','Paste your key here','Plak hier je sleutel'))+'"></label>'+rememberChoice(a.id)
      }
      if(builtin&&!hw)body+='<small>'+L('Détection du moteur local…','Looking for the local engine…','Lokale engine wordt gezocht…')+'</small>'
      else if(builtin&&!hw.active){
        body+=externalFolders()
        if(hw?.server&&hw.models.length)body+='<label>GGUF<select id="wizardGGUF">'+hw.models.map((x,i)=>'<option value="'+i+'">'+e(x.name)+' · ~'+x.estimate+' GB · '+e(tr(({good:'Favorable',tight:'Mémoire juste',bad:'Déconseillé',unknown:'À vérifier'})[x.fit]))+'</option>').join('')+'</select></label>'
        body+='<div class="row wrap">'+(hw?.server?w('addGGUF',icon('plus')+' GGUF')+(hw.models.length?w('activate',L('Activer ce modèle','Activate model','Model activeren'),'primary'):''):w('docs',L('Installer llama.cpp','Install llama.cpp','llama.cpp installeren'),'','oscar'))+'</div>'
        body+=w('store',L('Voir les modèles compatibles','Browse compatible models','Compatibele modellen bekijken'),'quiet')
      }else if(m.ready||!local){
        body+='<label>'+L('Modèle','Model','Model')+(local?'<select id="wizardModel">'+m.models.map(x=>'<option '+(model===x?'selected':'')+'>'+e(x)+'</option>').join('')+'</select>':'<input id="wizardModel" list="wizardOptions" value="'+e(model)+'"><datalist id="wizardOptions">'+m.models.map(x=>'<option value="'+e(x)+'"></option>').join('')+'</datalist>')+'</label>'
      }
      body+='<div class="row wrap">'+(key?w('docs',L('Obtenir une clé','Get a key','Een sleutel aanvragen')+icon('arrow',14),'quiet',a.id):a.id==='openai'?w('docs','Codex CLI','','codex'):local&&!builtin?w('docs',L('Télécharger','Download','Downloaden'),'',a.id):'')+
        w('again',icon('refresh')+L('Actualiser','Refresh','Vernieuwen'),'quiet')+'</div>'
      if(m.ready||!local)body+='<small>'+L('Le test envoie un seul message court. Il peut consommer du crédit.','The test sends one short message and may use credit.','De test stuurt één kort bericht en kan krediet verbruiken.')+'</small>'
    }
    if(m.id==='api'&&!m.ready)body+='<small>'+L('1. Ouvre le portail du fournisseur. 2. Crée une clé et colle-la ici. 3. Clique sur Tester, puis ajoute cette IA.','1. Open the provider portal. 2. Create and paste a key. 3. Test the connection and add this AI.','1. Open de website van de aanbieder. 2. Maak een sleutel en plak hem hier. 3. Test de verbinding en voeg de AI toe.')+'</small>'
    const guides=ai.filter(a=>a.id!=='genspark'&&ready(a))
    if(guides.length)body+='<details><summary>'+L('Besoin d’aide ? Demander à une IA','Need help? Ask an AI','Hulp nodig? Vraag het aan AI')+'</summary><small>'+L('Une requête avec le nom du fournisseur et les modes détectés. Aucune clé ni donnée de projet. Frais possibles.','One request with the service name and available modes. No keys or project content. Charges may apply.','Eén aanvraag met de dienstnaam en de gevonden opties. Geen sleutels of projectinhoud. Mogelijk betalend.')+'</small><div class="row"><select id="guide">'+guides.map(g=>'<option value="'+g.id+'">'+e(g.name)+'</option>').join('')+'</select>'+w('advice',L('Me guider','Guide me','Help mij'))+'</div></details>'
    const ok=tested.has([a.id,m.id,model].join('|'))
    body+='<div id="setResult" role="status">'+(ok?L('Connexion vérifiée','Connection verified','Verbinding gecontroleerd'):'')+'</div>'
    footer=back+(entry?w('remove',L('Retirer','Remove','Verwijderen'),'quiet'):'')+
      ((!account&&!local||m.ready)?w('test',L('Tester','Test','Testen'),''):'')+
      (!account&&!local||m.ready?next(L('Ajouter à l’équipe','Add to team','Aan team toevoegen'),'add'):'')
  }
  modal(title,'<div class="setupBox" translate="no"><div class="steps">'+[1,2,3].map(i=>'<span class="'+(i<=s.step?'filled':'')+'"></span>').join('')+'</div>'+body+'</div>',footer,'setupModal')
}
async function setupAct(key,arg,button){
  const s=setup
  const go=()=>{setupScreen()}
  if(key==='cancel')return close()
  if(key==='lang'){language=s.lang=arg;document.documentElement.lang=arg;render();return go()}
  if(key==='back'||key==='remove'){
    if(key==='remove')s.team=s.team.filter(a=>a.id!==s.id)
    if(s.id){s.id=null;s.mode=null;s.model=null}else s.step--
    return go()
  }
  if(key==='next'){if(s.step===2){s.folder=$('#setupRoot').value.trim();if(!s.folder)throw Error(L('Choisis un dossier.','Choose a folder.','Kies een map.'))}s.step++;return go()}
  if(key==='browse'){const v=await rpc('folder');if(v&&$('#setupRoot'))$('#setupRoot').value=v;return}
  if(key==='testAccounts'){
    const selected=accountCandidates(s)
    const added=[],failed=[],localFailed=[]
    s.failed=new Set()
    for(const {a,m,entry} of selected){
      if(!dialog.open||setup!==s)return
      const tag=[a.id,m.id,entry.model].join('|')
      const status=$('#setResult')
      if(status)status.textContent=L('Test en cours','Testing','Testen')+' · '+(m.account?m.name:a.name)+'…'
      try{
        await rpc('probe',{agent:entry,lang:s.lang})
        if(!dialog.open||setup!==s)return
        tested.add(tag)
        s.team.push(entry);added.push(a.name)
      }catch{tested.delete(tag);(m.account?failed:localFailed).push(a.name);s.failed.add(a.id)}
    }
    s.report=[added.length?L('Ajoutés','Added','Toegevoegd')+' · '+added.join(', '):'',failed.length?L('Compte à vérifier','Check sign-in','Aanmelding nakijken')+' · '+failed.join(', '):'',localFailed.length?L('Modèle local à vérifier','Check local model','Controleer lokaal model')+' · '+localFailed.join(', '):''].filter(Boolean).join('\n')
    if(dialog.open&&setup===s)go()
    return
  }
  if(key==='choose'){s.id=arg;s.mode=null;s.model=null;s.report='';return go()}
  if(key==='removeMuse'){s.team=s.team.filter(t=>t.id!=='muse');return go()}
  if(key==='mode'){s.mode=arg;s.model=null;return go()}
  if(key==='store')return change('store')
  if(key==='docs')return rpc('helpLink',{id:arg})
  if(['later','demo','finish'].includes(key)){
    if(s.projectId){
      await rpc('configure',{id:s.projectId,brief:s.projectBrief,team:s.team})
      return change('project',s.projectId)
    }
    await rpc('settings',{folder:s.folder,lang:s.lang,defaults:s.team})
    await refresh()
    close();render()
    if(key==='demo')return act('demo')
    return message(L('Préférences enregistrées.','Settings saved.','Instellingen opgeslagen.'))
  }
  const a=agent(s.id)
  const info=$('#setResult')
  const setInfo=text=>{if(info)info.textContent=text}
  if(key==='installVibe'&&a.id==='mistral'&&accountOf(a)?.canInstall){
    setInfo(L('Installation en cours…','Installing…','Installatie bezig…'))
    await rpc('installVibe')
    await refresh()
    if(dialog.open&&s===setup)go()
    return
  }
  if(key==='authorize'&&canSignIn(a.id)&&accountOf(a)?.id===s.mode){
    setInfo(signInHint())
    await rpc('authorizeAgent',{id:a.id})
    if(dialog.open&&s===setup&&s.id===a.id)return setupAct('test')
    return
  }
  if(key==='advice'){
    const guide=agent($('#guide').value)
    const m=chooseMode(guide)
    setInfo(L('Analyse de la configuration…','Checking your setup…','Instellingen controleren…'))
    setInfo(await rpc('advice',{provider:a.id,lang:s.lang,agent:{id:guide.id,mode:m.id,model:m.defaultModel}}))
    return
  }
  if(key==='addGGUF'){
    const path=await rpc('gguf')
    if(!path)return
    await rpc('register',{path})
  }
  if(key==='activate'){
    const model=hw.models[$('#wizardGGUF').value]
    if(model.fit==='bad')throw Error(L('Mémoire insuffisante. Essaie un modèle plus petit.','Insufficient memory. Try a smaller model.','Onvoldoende geheugen. Probeer een kleiner model.'))
    setInfo(L('Activation du modèle…','Activating model…','Model activeren…'))
    await rpc('start',{path:model.path})
  }
  if(['activate','again','addGGUF'].includes(key)){
    await refresh();render();if(dialog.open&&s===setup)go();return
  }
  const model=$('#wizardModel')?.value.trim()||a?.modes.find(x=>x.id===s.mode)?.defaultModel
  if(key==='test'||key==='add'){
    if(a?.id==='genspark'&&(!model||model==='default'))throw Error(L('Indique l’identifiant exact du modèle Genspark Router.','Enter the exact Genspark Router model ID.','Vul de exacte model-ID van Genspark Router in.'))
    const apiKey=$('#wizardKey')?.value.trim()
    if(apiKey){
      if(key==='test')await rpc('key',{id:a.id,key:apiKey})
      else await setCredential(a.id,apiKey)
      ai=await rpc('providers')
      if($('#wizardKey'))$('#wizardKey').value=''
      tested.clear()
    }
    const entry={id:a.id,mode:s.mode,model}
    const current=agent(s.id).modes.find(x=>x.id===s.mode)
    if(!current.ready){
      if(a.id==='lmstudio'&&apiKey){go();return}
      if(s.mode==='api'&&!apiKey)throw Error(L('Indique une clé pour le mode API.','Enter a key for API mode.','Voer een sleutel in voor de API-modus.'))
      throw Error(tr(current.detail))
    }
    if(key==='test'){
      setInfo(L('Test de connexion en cours…','Testing connection…','Verbinding testen…'))
      tested.delete([entry.id,entry.mode,entry.model].join('|'))
      const reply=await rpc('probe',{agent:entry,lang:s.lang})
      if(apiKey&&$('#remember')?.checked&&dialog.open&&s===setup&&s.id===entry.id&&s.mode===entry.mode)await setCredential(a.id,apiKey)
      tested.add([entry.id,entry.mode,entry.model].join('|'))
      if(s===setup&&dialog.open&&s.id===entry.id&&s.mode===entry.mode){
        s.model=model
        setupScreen()
        $('#setResult').textContent=L('Connexion réussie','Connected','Verbonden')+' · '+reply
        return
      }
      setInfo(L('Connexion réussie','Connected','Verbonden')+' · '+reply)
      return
    }
    const keep=s.team.filter(t=>t.id!==a.id)
    if(keep.length>=6)throw Error(L('Six IA maximum.','Up to six AI services.','Maximaal zes AI-diensten.'))
    s.team=[...keep,entry];s.id=null;s.mode=null;s.model=null
    go()
  }
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('button[data-w]')
  if(!b||b.disabled)return
  if(['test','add','testAccounts','authorize'].includes(b.dataset.w)){
    for(const node of all('[data-w],#wizardKey,#remember,#wizardModel'))node.disabled=true
  }
  b.disabled=true
  try{await setupAct(b.dataset.w,b.dataset.arg,b)}catch(err){
    const field=$('#setResult')
    if(field)field.textContent=quickError(setup?.id,err.message||String(err))
    else error(err)
  }finally{
    if(b.isConnected&&['test','add','testAccounts','authorize'].includes(b.dataset.w))for(const node of all('[data-w],#wizardKey,#remember,#wizardModel'))node.disabled=false
    b.disabled=false
  }
})

// Only an explicit click runs probes. The project, prompts and notes do not
// enter this flow. Keep existing API/local choices and save verified agents only.
function quickOffer(){
  const targets=quickTargets(),count=targets.length
  if(!count||base.live)return ''
  return '<div class="quickAgents row wrap"><div class="grow"><b>'+
    L('Agents détectés','Agents detected','Gevonden agenten')+' · '+count+'</b><small>'+
    L('Un test par agent, sans données du projet. Oscar complète ton équipe par défaut jusqu’à six IA. Frais ou quotas possibles.',
      'One test per agent, without project data. Oscar fills your default team with up to six AI services. Quotas or charges may apply.',
      'Eén test per agent, zonder projectgegevens. Oscar vult je standaardteam aan tot zes AI-diensten. Kosten of quota kunnen gelden.')+
    '</small>'+localTestNote(targets)+'</div>'+btn('quickConnect',L('Connecter mes IA','Connect my AI agents','Mijn AI verbinden'),'activity','primary')+'</div>'
}

function canSignIn(id){
  return !!(window.oscarNative||window.oscarDesktop)&&['openai','claude','gemini','mistral'].includes(id)
}
function signInHint(){
  return L('Valide la connexion chez le fournisseur. Oscar relancera un test à ton retour.','Approve sign-in with the provider. Oscar will retest on your return.','Bevestig je aanmelding bij de aanbieder. Oscar test daarna opnieuw.')
}
function quickError(id,message){
  if(canSignIn(id)&&id==='claude'&&/vérifie ton compte/i.test(message)){
    return L('Clique sur « Se connecter ». Si le test échoue encore, vérifie que Claude Code est à jour.',
      'Click “Sign in”. If the test still fails, check that Claude Code is up to date.',
      'Klik op ‘Aanmelden’. Mislukt de test opnieuw, controleer dan of Claude Code bijgewerkt is.')
  }
  if(canSignIn(id)&&['gemini','mistral'].includes(id)&&/connecte ton compte/i.test(message)){
    return L('Clique sur « Se connecter ». Après validation, Oscar relancera le test automatiquement.',
      'Click “Sign in”. Oscar will retest automatically after you approve.',
      'Klik op ‘Aanmelden’. Na je bevestiging test Oscar automatisch opnieuw.')
  }
  return tr(message||L('Connexion à vérifier','Check connection','Controleer de verbinding'))
}
async function quickConnect(){
  if(base.live)return message(L('Attends la fin de la mission.','Wait for the mission to finish.','Wacht tot de opdracht is voltooid.'))
  const targets=quickTargets()
  if(!targets.length)return wizard(null,null,3)
  const working=L('Test en cours…','Testing…','Testen…')
  const good=L('Connexion vérifiée','Connection verified','Verbinding gecontroleerd')
  modal(L('Connecter mes IA','Connect my AI agents','Mijn AI verbinden'),
    '<div class="agentResults" translate="no">'+targets.map(({a,m,entry})=>
      '<div class="row">'+avatar(a.id)+'<div class="grow"><b>'+e(providerName(a)+(m.id==='local'?' · '+entry.model:''))+'</b><small id="check-'+a.id+'" role="status">'+working+'</small></div>'+
      (canSignIn(a.id)?'<button type="button" class="signIn" id="auth-'+a.id+'" hidden>'+L('Se connecter','Sign in','Aanmelden')+'</button>':'')+'</div>'
    ).join('')+'<p id="quickReport" role="status">'+L('Garde cette fenêtre ouverte pour enregistrer les résultats.','Keep this window open to save the results.','Laat dit venster open om de resultaten op te slaan.')+'</p></div>',
    btn('close',L('Fermer','Close','Sluiten'),'','quiet'),'setupModal')
  const report=$('#quickReport'), lang=language
  const here=()=>dialog.open&&report.isConnected&&report===$('#quickReport')
  const entries=new Map(),added=new Set()
  async function check({a,m,entry}){
    const label=$('#check-'+a.id)
    const tag=[a.id,m.id,entry.model].join('|')
    tested.delete(tag)
    label.textContent=working
    try{
      await rpc('probe',{agent:entry,lang})
      tested.add(tag)
      label.textContent=good
      label.className='verifiedAgent'
      entries.set(a.id,entry)
    }catch(error){
      label.textContent=quickError(a.id,error.message)
      label.className='failedAgent'
    }
  }
  async function save(){
    if(!here())return
    const team=structuredClone(base.settings?.defaults||[])
    const before=added.size
    for(const {a} of targets){
      const entry=entries.get(a.id)
      if(!entry)continue
      const i=team.findIndex(t=>t.id===entry.id)
      if(i>=0&&team[i].mode!=='relay')continue
      if(i<0&&team.length>=6)continue
      if(i>=0)team[i]=entry
      else team.push(entry)
      added.add(entry.id)
    }
    if(added.size>before){
      await rpc('settings',{folder:base.base,lang,defaults:team})
      base=await rpc('init')
    }
    if($('#idea'))homeDraft=$('#idea').value
    if(['team','home'].includes(page))render()
    report.textContent=L('IA connectées','Connected agents','Verbonden agenten')+' · '+entries.size+'/'+targets.length+'   ·   '+
      L('Ajouts à ton équipe','Added to your team','Toegevoegd aan je team')+' · '+added.size+
      (entries.size>added.size?' · '+L('Tes choix existants sont conservés.','Existing choices are preserved.','Je eerdere keuzes blijven behouden.'):'')
  }
  // Avoid starting several local model loads at once.
  const accounts=targets.filter(({m})=>m.account).map(check)
  for(const target of targets){
    if(!here())break
    if(target.m.id==='local')await check(target)
  }
  await Promise.all(accounts)
  if(!here())return
  await save()
  if(!here())return
  dialog.querySelector('footer').insertAdjacentHTML('beforeend',btn('agents',L('Voir mon équipe','View my team','Mijn team bekijken'),'team','primary'))
  for(const target of targets){
    const {a}=target
    if(!canSignIn(a.id))continue
    const button=$('#auth-'+a.id)
    if(!button||entries.has(a.id))continue
    button.hidden=false
    button.addEventListener('click',async()=>{
      const label=$('#check-'+a.id)
      for(const b of all('.signIn'))b.disabled=true
      label.textContent=signInHint()
      try{
        await rpc('authorizeAgent',{id:a.id})
        if(!here())return
        await check(target)
        if(!here())return
        button.hidden=entries.has(a.id)
        await save()
      }catch(error){label.textContent=quickError(a.id,error.message)}
      finally{if(here())for(const b of all('.signIn'))b.disabled=false}
    })
  }
}
