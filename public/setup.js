'use strict'
// Team preferences contain IDs only. Secret storage is opt-in and handled by the native host.
function available(t){
  const m=agent(t.id)?.modes.find(x=>x.id===t.mode)
  return m?.ready&&(m.id!=='local'||m.models.includes(t.model))
}
let setup
const tested=new Set()
function wizard(id,project){
  setup={folder:base.base,team:structuredClone(base.settings?.defaults||[]),lang:language,step:id?3:1,id}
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
    footer=w('demo',L('Découvrir sans clé','Try without a key','Proberen zonder sleutel'),'quiet')+next(L('Commencer','Get started','Starten'))
  }else if(s.step===2){
    body='<h2>'+L('Où enregistrer tes projets ?','Where should projects be saved?','Waar wil je projecten opslaan?')+'</h2><p>'+L('Oscar créera un sous-dossier par projet. Tu pourras choisir un autre emplacement à chaque création.','Oscar creates a folder for each project. You can choose a different location each time.','Oscar maakt een map voor elk project. Je kunt telkens een andere locatie kiezen.')+'</p>'+
      '<label>'+L('Dossier par défaut','Default folder','Standaardmap')+'<div class="row"><input id="setupRoot" value="'+e(s.folder)+'">'+browse+'</div></label>'+
      '<div class="setInfo">'+icon('lock')+'<small>'+L('Les fichiers du dossier restent sur ton ordinateur. Seuls le brief, les notes que tu partages et les résultats de la mission sont transmis aux IA choisies.','Folder files stay on your computer. Only your brief, shared notes and mission results go to the AI services you select.','De bestanden blijven op je computer. Alleen je opdracht, gedeelde notities en resultaten gaan naar de gekozen AI-diensten.')+'</small></div>'
    footer=back+next(L('Choisir mes IA','Choose AI services','AI-diensten kiezen'))
  }else if(!s.id){
    const missing=s.team.filter(t=>!available(t))
    const local=ai.find(a=>a.modes.some(m=>m.id==='local'&&m.ready))
    body='<h2>'+(s.projectId?e(p.name):L('Compose ton équipe par défaut','Build your default team','Stel je standaardteam samen'))+'</h2><p>'+L('Choisis deux IA pour un contrôle indépendant ou démarre avec un seul modèle local. Tu pourras modifier cette sélection par projet.','Choose two AI services for a separate review or start with one local model. You can change the team per project.','Kies twee AI-diensten voor een aparte controle of start met één lokaal model. Je kunt het team per project wijzigen.')+'</p>'+
      (missing.length?'<div class="notice">'+L('À reconnecter','Reconnect','Opnieuw verbinden')+' · '+missing.map(t=>e(agent(t.id)?.name||t.id)).join(', ')+'</div>':'')+
      (!s.team.length&&local?w('choose',icon('cpu')+L('Utiliser un modèle déjà disponible','Use an available local model','Een beschikbaar lokaal model gebruiken')+' · '+e(local.name),'',local.id):'')+
      '<div class="setGrid">'+[...ai].sort((a,b)=>Number(b.id==='oscar')-Number(a.id==='oscar')).map(a=>{
        const chosen=s.team.find(x=>x.id===a.id)
        const note=chosen?(!available(chosen)?L('Reconnecter','Reconnect','Opnieuw verbinden'):chosen.mode==='relay'?L('Copier-coller','Copy and paste','Kopiëren en plakken'):chosen.model):ready(a)?L('Détecté · tester','Detected · test','Gevonden · testen'):a.id==='oscar'?L('Sur cet ordinateur','On this computer','Op deze computer'):a.desktop?L('App détectée','App detected','App gevonden'):a.modes[0].id==='local'?L('Serveur local','Local server','Lokale server'):L('API ou app','API or app','API of app')
        return w('choose',avatar(a.id)+'<div class="grow"><b>'+e(a.name)+'</b><small>'+e(note)+'</small></div>'+icon(chosen?'check':'chev',16),'pick '+(chosen?'chosen':''),a.id)
      }).join('')+'</div><small>'+L('Sélection','Selected','Geselecteerd')+' · '+s.team.length+'/6</small>'
    footer=(s.projectId?w('cancel',L('Annuler','Cancel','Annuleren'),'quiet'):back)+(s.team.length||s.projectId?next(L('Enregistrer','Save','Opslaan'),'finish'):later)
  }else{
    const a=agent(s.id),entry=s.team.find(t=>t.id===s.id)
    const m=a.modes.find(x=>x.id===s.mode)||chooseMode(a,entry)
    s.mode=m.id
    const relay=m.id==='relay',local=m.id==='local',builtin=a.id==='oscar',key=a.keyEnv&&!relay&&!(m.id==='cli'&&a.id==='openai')
    const model=s.model??(entry?.mode===m.id?entry.model:null)??m.defaultModel
    const short={api:L('Clé API','API key','API-sleutel'),cli:m.name,local:L('Modèle local','Local model','Lokaal model'),relay:L('App manuelle','Manual app','App handmatig')}
    const details=relay?L('Aucune clé. Oscar prépare une consigne à copier dans ton application. Colle sa réponse dans Oscar pour passer à la suite.','No key required. Copy the prompt from Oscar to your app and paste the answer back to continue.','Geen sleutel nodig. Kopieer de opdracht naar je app en plak het antwoord in Oscar om verder te gaan.'):
      m.id==='api'?L('Les appels API peuvent être facturés séparément de ton abonnement. Ta clé est temporaire par défaut.','API usage may be billed separately from your subscription. Keys are temporary by default.','API-gebruik kan los van je abonnement worden aangerekend. Sleutels zijn standaard tijdelijk.'):
      builtin&&!hw?.active?L('Sélectionne un modèle GGUF de confiance. Oscar utilise llama.cpp pour le faire fonctionner sur ton ordinateur.','Choose a trusted GGUF model. Oscar uses llama.cpp to run it on this computer.','Kies een vertrouwd GGUF-model. Oscar gebruikt llama.cpp om het op deze computer uit te voeren.'):tr(m.detail)
    body='<div class="row">'+avatar(a.id)+'<h2>'+e(a.name)+'</h2></div><div class="languages">'+a.modes.map(x=>w('mode',x.id==='cli'?e(x.name):short[x.id],x.id===m.id?'chosen':'',x.id)).join('')+'</div><p>'+e(details)+'</p>'
    if(!relay){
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
    if(!relay&&m.id==='api'&&!m.ready)body+='<small>'+L('1. Ouvre le portail du fournisseur. 2. Crée une clé et colle-la ici. 3. Clique sur Tester, puis ajoute cette IA.','1. Open the provider portal. 2. Create and paste a key. 3. Test the connection and add this AI.','1. Open de website van de aanbieder. 2. Maak een sleutel en plak hem hier. 3. Test de verbinding en voeg de AI toe.')+'</small>'
    const guides=ai.filter(ready)
    if(guides.length)body+='<details><summary>'+L('Besoin d’aide ? Demander à une IA','Need help? Ask an AI','Hulp nodig? Vraag het aan AI')+'</summary><small>'+L('Une requête avec le nom du fournisseur et les modes détectés. Aucune clé ni donnée de projet. Frais possibles.','One request with the service name and available modes. No keys or project content. Charges may apply.','Eén aanvraag met de dienstnaam en de gevonden opties. Geen sleutels of projectinhoud. Mogelijk betalend.')+'</small><div class="row"><select id="guide">'+guides.map(g=>'<option value="'+g.id+'">'+e(g.name)+'</option>').join('')+'</select>'+w('advice',L('Me guider','Guide me','Help mij'))+'</div></details>'
    const ok=tested.has([a.id,m.id,model].join('|'))
    body+='<div id="setResult" role="status">'+(ok?L('Connexion vérifiée','Connection verified','Verbinding gecontroleerd'):'')+'</div>'
    footer=back+(entry?w('remove',L('Retirer','Remove','Verwijderen'),'quiet'):'')+
      (!relay&&(!local||m.ready)?w('test',L('Tester','Test','Testen'),''):'')+
      (relay||!local||m.ready?next(L('Ajouter à l’équipe','Add to team','Aan team toevoegen'),'add'):'')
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
  if(key==='choose'){s.id=arg;s.mode=null;s.model=null;return go()}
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
  if(key==='advice'){
    const guide=agent($('#guide').value)
    const m=guide.modes.find(x=>x.ready&&x.id!=='relay')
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
  const model=$('#wizardModel')?.value.trim()||'application'
  if(key==='test'||key==='add'){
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
      if(s.mode==='api'&&!apiKey)throw Error(L('Colle une clé ou choisis « App manuelle » pour utiliser le copier-coller.','Paste a key or choose Manual app to use copy and paste.','Plak een sleutel of kies App handmatig om te kopiëren en plakken.'))
      throw Error(tr(current.detail))
    }
    if(key==='test'){
      setInfo(L('Test de connexion en cours…','Testing connection…','Verbinding testen…'))
      const reply=await rpc('probe',{agent:entry})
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
  if(b.dataset.w==='test'||b.dataset.w==='add'){
    for(const node of all('[data-w],#wizardKey,#remember,#wizardModel'))node.disabled=true
  }
  b.disabled=true
  try{await setupAct(b.dataset.w,b.dataset.arg,b)}catch(err){
    const field=$('#setResult')
    if(field)field.textContent=tr(err.message||String(err))
    else error(err)
  }finally{
    if(b.isConnected&&['test','add'].includes(b.dataset.w))for(const node of all('[data-w],#wizardKey,#remember,#wizardModel'))node.disabled=false
    b.disabled=false
  }
})
