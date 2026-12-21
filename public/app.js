'use strict'
const $=q=>document.querySelector(q), all=q=>[...document.querySelectorAll(q)]
const e=s=>String(s??'').replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[x])
const date=s=>new Date(s).toLocaleString(locale(),{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
const token=location.hash.slice(1)
if(token){sessionStorage.setItem('oscar',token);history.replaceState(null,'','/')}
async function rpc(action,payload={}){
  if(window.oscarDesktop)return window.oscarDesktop(action,payload)
  if(window.oscarNative)return window.oscarNative(action,payload)
  const res=await fetch('/rpc',{method:'POST',headers:{'X-Oscar':sessionStorage.getItem('oscar')||'','Content-Type':'application/json'},body:JSON.stringify({action,payload})})
  if(!res.ok)throw Error('Relance Oscar IA pour ouvrir une session locale.')
  const r=await res.json()
  if(r.error)throw Error(r.error)
  return r.value
}
let base,hw,ai=[],page='home',p=null,idx=0,tab='log',graph,feedTimer,toastTimer,homeDraft='',noteView='graph',activation=false
const dialog=$('#modal'),view=$('#view')
const status={draft:'Brouillon',approved:'Validé',running:'En cours',review:'En contrôle',revision:'À corriger',working:'Production',pending:'En attente',blocked:'À revoir',error:'Erreur',stopped:'Arrêté',offline:'Introuvable',interrupted:'Interrompu'}
const pages={store:['download','Catalogue IA'],pilot:['activity','Pilote'],home:['home','Accueil'],projects:['folder','Projets'],brain:['brain','Cerveau partagé'],team:['team','Connexions IA'],engine:['cpu','Oscar Local'],project:['layers','Atelier']}
const colors={claude:'#fa986e',openai:'#6cddbc',gemini:'#84aeff',muse:'#e4a6ff',mistral:'#ffb253',deepseek:'#85a1ff',ollama:'#ebebf5',lmstudio:'#b6a4ff',oscar:'#bc9fff'}
const agent=id=>ai.find(a=>a.id===id)
const avatar=id=>'<span class="avatar" style="--ink:'+(colors[id]||'#bbaaff')+'">'+(window.brandIcon(id)||'✣')+'</span>'
const avatars=items=>'<span class="faces">'+items.map(t=>avatar(t.id)).join('')+'</span>'
const badge=s=>'<span class="badge '+e(s)+'">'+e(status[s]||s)+'</span>'
const btn=(a,t,i='',cls='',v='',attr='')=>'<button type="button" class="'+cls+'" data-do="'+a+'" data-val="'+e(v)+'" '+attr+'>'+(i?icon(i):'')+t+'</button>'
const close=()=>dialog.close()
dialog.addEventListener('close',()=>{
  if(dialog.contains($('#toast')))document.body.append($('#toast'))
  if(!dialog.open){sbClosed();oauthClosed();museClosed();gsClosed();manusClosed();cliClosed();dialog.innerHTML=''}
})
function message(s,bad=false){
  clearTimeout(toastTimer)
  let t=$('#toast')
  if(dialog.open)dialog.append(t);else document.body.append(t)
  t.textContent=s;t.className=bad?'show bad':'show'
  toastTimer=setTimeout(()=>{t.className=''},bad?8000:3300)
}
function error(err){message(err.message||String(err),true)}
function modal(title,body,foot='',cls=''){
  if(dialog.contains($('#toast')))document.body.append($('#toast'))
  dialog.className=cls
  dialog.innerHTML='<div class="row spread"><h2>'+e(title)+'</h2>'+btn('close','','close','quiet square','','aria-label="Fermer"')+'</div><div class="body">'+body+'</div>'+(foot?'<footer>'+foot+'</footer>':'')
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
}
let keyring={enabled:false,ids:[]}
async function refreshKeys(){
  if(window.oscarNative||window.oscarDesktop)keyring=await rpc('keyStatus').catch(()=>({enabled:false,ids:[]}))
}
function rememberChoice(id){
  if(id==='genspark')return '<small>'+L('Clé de session et crédits Router distincts du forfait Genspark. Copie l’identifiant exact du modèle depuis le portail.','Use a session key and separate Router credits. Copy the exact model ID from the portal.','Gebruik een sessiesleutel en aparte Router-tegoeden. Kopieer de exacte model-ID uit het portaal.')+'</small>'
  if(id==='muse')return '<small>'+L('Clé Meta limitée à cette session. Muse Code se connecte séparément dans CLI.','Session-only Meta key. Connect Muse Code separately under CLI.','Meta-sleutel voor deze sessie. Verbind Muse Code afzonderlijk via CLI.')+'</small>'
  const stored=keyring.ids.includes(id)
  return (stored?'<small>'+L('Clé enregistrée. Une clé temporaire la remplace jusqu’à la fermeture.','Key saved. A temporary key overrides it until you quit.','Sleutel opgeslagen. Een tijdelijke sleutel vervangt deze tot je afsluit.')+'</small>':'')+
    (keyring.enabled?'<label class="row"><input type="checkbox" id="remember">'+L('Mémoriser la nouvelle clé dans le coffre du système','Save the new key in system-protected storage','Nieuwe sleutel in de systeemkluis bewaren')+'</label>':
    '<small>'+L('Clé temporaire pour cette session.','Temporary key for this session.','Tijdelijke sleutel voor deze sessie.')+'</small>')
}
async function setCredential(id,key){
  const action=['muse','genspark'].includes(id)?'key':key?(keyring.enabled&&$('#remember')?.checked?'keyStore':'key'):keyring.ids.includes(id)?'keyForget':'key'
  await rpc(action,{id,key})
  tested.clear()
  await refreshKeys()
}
function picker(proj){
  return btn('open','<span class="projectName">'+e(proj.name)+'</span>'+ (proj.status==='running'?'<i class="dot"></i>':''),'folder','nav '+(p?.id===proj.id&&['project','brain'].includes(page)?'active':''),proj.id)
}
function frame(){
  const nav=k=>btn('page',pages[k][1],pages[k][0],'nav '+(page===k?'active':''),k)
  $('#side').innerHTML='<div class="brand"><img src="logo.svg" alt="">Oscar IA</div>'+btn('new','Nouveau projet','plus','new')+
    '<nav>'+nav('home')+nav('projects')+nav('brain')+nav('pilot')+'</nav><div class="sep"></div><small>Intelligence</small>'+nav('team')+nav('engine')+nav('store')+
    btn('sbLandingKey','Second Brain','secondBrain','nav sbDirect','','aria-label="Second Brain" title="'+L('Connecter Second Brain','Connect Second Brain','Second Brain verbinden')+'"')+
    cliNav()+btn((window.oscarNative||window.oscarDesktop)&&!base.simulation?'manusApi':'manusOpen','Manus','star','nav','','aria-label="Manus"')+
    (base.projects.length?'<div class="sep"></div><small>Récents</small><div class="recent">'+base.projects.slice(0,6).map(picker).join('')+'</div>':'')+
    '<div class="bottom">'+btn('wizard',L('Assistant de démarrage','Setup assistant','Starthulp'),'star','nav')+'<div class="footnote">'+icon('lock',14)+' Données du projet sur disque</div></div>'
  $('#top').innerHTML='<div class="row crumb">'+icon(pages[page][0])+' '+pages[page][1]+(p&&['project','brain'].includes(page)?icon('chev',14)+'<b>'+e(p.name)+'</b>'+(p.demo?badge('Simulation'):''):'')+'</div><div class="row">'+(base.live?btn('open','<i class="dot"></i> Mission en cours','','quiet',base.live):'')+
    btn('page','<i class="dot '+(hw?.active?'':'off')+'"></i> '+e(hw?.active||'Moteur au repos'),'','quiet','engine')+
    btn('wizard',language.toUpperCase(),'','quiet')+btn('help','','help','quiet square','','aria-label="Aide"')+'</div>'
}
function heading(t,sub,buttons=''){return '<div class="heading spread"><div><h1>'+e(t)+'</h1><p>'+e(sub)+'</p></div><div class="row">'+buttons+'</div></div>'}
function empty(t,body,b=''){return '<div class="blank"><h3>'+e(t)+'</h3><p>'+e(body)+'</p>'+b+'</div>'}
function cards(list){
  return '<div class="panel">'+list.map(x=>btn('open','<span class="tile">'+icon('folder',20)+'</span><span class="grow"><b>'+e(x.name)+'</b><small>'+e(x.root)+'</small></span>'+avatars(x.team)+(x.demo?badge('Simulation'):'')+badge(x.status)+'<time>'+e(x.updated?date(x.updated):'')+'</time>'+icon('chev',16),'','line',x.id)).join('')+'</div>'
}
const ready=a=>a.modes.some(m=>m.ready&&m.id!=='relay')
function accountSummary(){
  const clients=quickTargets()
  const verified=clients.filter(({a,m,entry})=>tested.has([a.id,m.id,entry.model].join('|')))
  if(verified.length)return L('Connexions vérifiées','Verified connections','Geverifieerde verbindingen')+' · '+verified.length
  if(clients.length)return L('Agents détectés','Agents detected','Gevonden agenten')+' · '+clients.length
  return L('Configurer mes IA','Set up AI services','AI instellen')
}
function home(){
  return '<div class="hero"><canvas id="orb" aria-hidden="true"></canvas><div><h1>Que veux-tu créer ?</h1><p>Décris ton projet. Choisis tes IA.<br>Oscar coordonne le travail et la relecture.</p></div></div>'+
  '<div class="composer"><textarea id="idea" maxlength="4000" aria-label="Description du projet" placeholder="Par exemple, crée un site pour mon studio photo avec une galerie et un formulaire de réservation…">'+e(homeDraft)+'</textarea><div class="row spread wrap">'+
  btn('connections',avatars((ai.some(ready)?ai.filter(ready):ai).slice(0,4))+accountSummary()+icon('chev',14),'','quiet facesBtn')+
  btn('new','Continuer '+icon('arrow'),'','primary')+'</div></div>'+
  '<div class="suggestions">'+['Site web','Application','Campagne','Automatisation'].map((x,i)=>btn('suggest',x,'','pill',i)).join('')+'</div>'+
  quickOffer()+sbCard()+
  '<div class="section"><h2>Prise en main</h2></div><div class="duo">'+
  btn('demo','<canvas id="hills"></canvas><div><small>Démo hors ligne</small><h3>Portfolio photo</h3><span class="link">'+icon('play',15)+' Lancer la simulation</span></div>','','demoCard panel')+
  btn('page','<div class="row"><span class="tile">'+icon('cpu',22)+'</span><div class="grow"><h3>Oscar Local</h3><small>'+e(hw?.cpu||'Analyse de la machine…')+(hw?' · '+Math.round(hw.ram)+' Go':'')+'</small></div>'+icon('chev')+'</div><div class="hwstat">'+(hw?localCount():'Détection du matériel en cours')+'</div>','','localCard panel','engine')+'</div>'+
  (base.projects.length?'<div class="section"><h2>Projets récents</h2>'+btn('page','Tout voir '+icon('arrow',15),'','quiet','projects')+'</div>'+cards(base.projects.slice(0,3)):'')
}
function externalFolders(){
  if(!hw?.external?.length)return ''
  return '<div class="notice external"><b>'+L('Modèles sur disque externe','Models on an external drive','Modellen op een externe schijf')+'</b><small>'+L('Choisis la bibliothèque à analyser pour cette session. Les fichiers restent à leur emplacement.','Select the model folder to scan for this session. Files stay where they are.','Kies de map die je deze sessie wilt scannen. De bestanden blijven op hun plaats.')+'</small>'+
    hw.external.map((path,i)=>'<div class="row"><small class="grow path">'+e(path)+'</small>'+btn('scanFolder',L('Choisir','Choose','Kiezen'),'folder','',i)+'</div>').join('')+'</div>'
}
function localCount(){
  if(hw.external?.length&&!hw.models.length)return L('Dossiers externes à sélectionner','Choose external folders','Kies externe mappen')
  if(hw.partial)return hw.models.length+' · '+L('Détection partielle','Partial scan','Onvolledige scan')
  const n=hw.models.length
  return n?(n+' modèle'+(n>1?'s locaux détectés':' local détecté')):'Ajouter un modèle GGUF'
}
function projects(){
  return heading('Projets','Chaque projet possède son propre dossier, son équipe et sa mémoire.',btn('existing','Ouvrir un dossier','folder')+btn('new','Créer','plus','primary'))+
    (base.projects.length?cards(base.projects):empty('Aucun projet pour l’instant','Commence par le scénario de démonstration ou crée ton premier projet.',btn('demo','Simuler un portfolio','play')))
}
function createForm(existing=false){
  modal(existing?'Ouvrir un dossier':'Nouveau projet',
    (existing?'':'<label>Nom du projet<input id="name" maxlength="80" placeholder="Mon studio photo" autocomplete="off"></label>')+
    '<label>'+(existing?'Dossier du projet':'Créer le dossier du projet dans')+'<div class="row"><input id="root" value="'+e(existing?'':base.base)+'" placeholder="Chemin absolu">'+btn('browse','Parcourir','folder')+'</div></label>'+
    '<label>Description du projet<textarea id="brief" rows="5" maxlength="4000" placeholder="Quel résultat veux-tu obtenir ?">'+e(homeDraft)+'</textarea></label>'+
    '<small>'+(existing?'Si le projet Oscar existe déjà, sa description sera conservée. Sinon, remplis la description pour initialiser le dossier.':'Tu pourras composer ton équipe avant de lancer une mission.')+' Les fichiers existants ne sont pas transmis aux IA.</small>',
    btn(existing?'new':'existing',existing?'Créer un dossier':'Utiliser un dossier existant','', 'quiet')+btn('create',existing?'Ouvrir':'Créer le projet','arrow','primary',existing?'yes':'no'))
  $(existing?'#root':'#name').focus()
}
function lastTestedModel(a,m){
  if(!m.ready || m.id!=='api' || !['muse','genspark'].includes(a.id))return ''
  const prefix=a.id+'|'+m.id+'|'
  return [...tested].findLast(tag=>tag.startsWith(prefix))?.slice(prefix.length)||''
}
function teamPage(){
  const connected=quickTargets()
  const desktop=ai.filter(a=>a.desktop&&accountOf(a))
  return heading('Connexions IA',L('Tout le travail se fait dans Oscar. Teste les agents détectés ou choisis une API.','All work happens in Oscar. Test the agents found or select an API.','Alles gebeurt in Oscar. Test de gevonden agenten of kies een API.'),btn('refresh','Actualiser','refresh')+btn('agents',L('Composer mon équipe','Build my team','Team samenstellen'),'team','primary'))+
  cliCard()+sbCard()+manusCard()+quickOffer()+
  '<details class="cliTrials"><summary>'+L('Essais hors ligne de Muse et Genspark','Offline demos of Muse and Genspark','Offline demo’s van Muse en Genspark')+'</summary>'+
    btn('museOpen',L('Muse · Simulation','Muse · Simulation','Muse · Simulatie'),'star')+gsCard()+'</details>'+
  (desktop.length?'<div class="notice row wrap">'+avatars(desktop)+'<div class="grow"><b>'+L('Applications détectées','Apps detected','Gevonden apps')+' · '+desktop.length+'</b><small>'+desktop.map(a=>e(a.desktopName||a.name)).join(' · ')+'</small></div><b>'+L('Agents détectés','Agents detected','Gevonden agenten')+' · '+connected.length+'</b></div>':'')+
  '<div class="catalog">'+[...ai].sort((a,b)=>Number(!!accountOf(b)?.ready)-Number(!!accountOf(a)?.ready)||Number(b.desktop)-Number(a.desktop)).map(a=>{
    const account=accountOf(a), current=chooseMode(a)
    const target=quickTarget(a)
    const last=lastTestedModel(a,current)
    const verified=current.ready&&tested.has([a.id,current.id,last||target?.entry.model||current.defaultModel].join('|'))
    const text=current.account?(current.ready?
      L('Les réponses arrivent dans Oscar avec la connexion de cet agent.','Replies arrive in Oscar through this agent’s sign-in.','Antwoorden komen in Oscar via de aanmelding van deze agent.'):
      L('Le connecteur doit être installé séparément.','Install the client separately.','Installeer de client afzonderlijk.')):tr(current.detail)
    return '<article class="panel"><div class="row">'+avatar(a.id)+'<h3 class="grow">'+e(providerName(a))+'</h3>'+(a.desktop?badge('App détectée'):'')+'</div>'+
    '<div class="mode"><b><i class="dot '+(verified?'':'off')+'"></i>'+e(modeName(current))+'</b><small>'+e(text)+'</small></div>'+
    (verified?'<small>'+L('Connexion vérifiée','Connection verified','Verbinding gecontroleerd')+(last?' · '+e(last):'')+'</small>':account&&current.account&&current.ready?'<small>'+e(clientLabel(account))+'</small>':'')+
    '<footer class="wrap">'+(['muse','genspark'].includes(a.id)?btn('cliOpen','CLI','cpu','',a.id==='muse'?'muse':'gencode'):'')+btn('connect',['muse','genspark'].includes(a.id)?'API':L('Configurer','Set up','Instellen'),'','primary',a.id)+(a.keyEnv&&(keyring.ids.includes(a.id)||a.modes.some(m=>m.id==='api'&&m.ready))?btn('key','Clé','key','',a.id):'')+(a.id==='oscar'?btn('page','Moteur local','cpu','','engine'):'')+(ready(a)?btn('probe','Tester','activity','quiet',a.id):'')+'</footer></article>'
  }).join('')+'</div>'
}
function chooseMode(a,t){
  const modes=connectionModes(a)
  return modes.find(m=>m.id===t?.mode)||modes.find(m=>m.ready)||modes[0]
}
function modeDetail(a,m,model){
  if(m.ready&&tested.has([a.id,m.id,model].join('|')))return L('Connexion vérifiée','Connection verified','Verbinding gecontroleerd')
  if(m.account)return m.installed?L('Agent dans Oscar · compte à vérifier','Agent in Oscar · check sign-in','Agent in Oscar · aanmelding controleren'):clientLabel(m)
  return tr(m.detail)
}
function agentConfig(a,t,check=true,selected=!!t){
  const modes=connectionModes(a)
  const m=chooseMode(a,t),name=t?.mode===m.id?t.model:(lastTestedModel(a,m)||m.defaultModel)
  const options=m.models.map(v=>'<option value="'+e(v)+'" '+(name===v?'selected':'')+'>'+e(v)+'</option>').join('')
  const detail=modeDetail(a,m,name)
  return '<div class="agentconfig" data-id="'+a.id+'"><div class="row">'+(check?'<input type="checkbox" aria-label="'+e(a.name)+'" '+(selected?'checked':'')+'>':'')+avatar(a.id)+'<b class="grow">'+e(providerName(a))+'</b>'+
    '<select aria-label="Connexion" class="protocol">'+modes.map(x=>'<option value="'+x.id+'" '+(m===x?'selected':'')+'>'+e(modeName(x))+'</option>').join('')+'</select>'+
    (m.id==='local'?'<select class="model" aria-label="Modèle">'+(options||'<option value="">Aucun modèle</option>')+'</select>':m.account&&m.models.length===1?'<input class="model" type="hidden" value="'+e(name)+'">':'<input class="model" aria-label="Modèle" value="'+e(name)+'" list="models-'+a.id+'"><datalist id="models-'+a.id+'">'+options+'</datalist>')+'</div><small><i class="dot '+(m.ready?'':'off')+'"></i><span class="mode-detail">'+e(detail)+'</span></small></div>'
}
function readTeam(){
  return all('.agentconfig').filter(x=>!x.querySelector('[type=checkbox]')||x.querySelector('[type=checkbox]').checked).map(x=>({id:x.dataset.id,mode:x.querySelector('.protocol').value,model:x.querySelector('.model').value.trim()}))
}
function configure(){
  modal('Équipe et mission','<label>Description<textarea id="brief" maxlength="4000" rows="3">'+e(p.brief)+'</textarea></label><p>Sélectionne 2 à 6 IA distinctes. La première du tableau prépare le plan. Chaque tâche est relue par une autre IA.</p>'+
    '<small>'+L('Pour un essai hors ligne, un seul modèle local peut aussi jouer les deux rôles.','For offline testing, one local model can fill both roles.','Voor een offline test kan één lokaal model beide rollen vervullen.')+'</small>'+
    museTeamNotice(p.team)+ai.map(a=>agentConfig(a,p.team.find(t=>t.id===a.id))).join(''),btn('projectWizard',L('Connexion guidée','Guided setup','Verbindingshulp'),'star','quiet')+btn('saveTeam','Enregistrer','check','primary'),'wide')
}
function enginePage(){
  if(!hw)return empty('Analyse du matériel…','Détection des modèles et de la mémoire disponible.',btn('refresh','Actualiser','refresh'))
  const f=n=>Number(n).toLocaleString(locale(),{maximumFractionDigits:1})+' Go'
  const fits={good:'Favorable',tight:'Mémoire juste',bad:'Déconseillé',unknown:'À vérifier'}
  const spec=(l,v)=>'<div><small>'+l+'</small><h3>'+e(v)+'</h3></div>'
  return heading('Oscar Local','Exécute un modèle GGUF sur cet ordinateur avec llama.cpp.',btn('refresh','','refresh','square','','aria-label="Analyser"')+btn('scanFolder',L('Dossier','Folder','Map'),'folder')+btn('addModel','Ajouter un GGUF','plus')+btn('page','Catalogue IA','download','primary','store'))+
    '<div class="spec panel">'+spec('Processeur',hw.cpu)+spec('Graphisme',hw.gpu||'Non détecté')+spec('Mémoire vive',f(hw.ram))+spec('Disponible estimé',f(hw.free))+(hw.vram?spec('Mémoire vidéo',f(hw.vram)):'')+'</div>'+
    '<div class="section"><h2>'+e(localCount())+'</h2>'+badge(hw.server?'llama.cpp détecté':'Moteur absent')+'</div>'+
    externalFolders()+
    (hw.partial?'<div class="notice row spread">'+L('Certaines bibliothèques tardent à répondre. Ajoute ton fichier GGUF directement ou relance l’analyse.','Some folders are slow to respond. Add your GGUF file directly or rescan.','Sommige mappen reageren traag. Voeg je GGUF-bestand toe of scan opnieuw.')+btn('refresh','Actualiser','refresh')+'</div>':'')+
    (!hw.server?'<div class="notice">Installe llama.cpp avec llama-server ou llama-completion dans le PATH, puis relance Oscar.</div>':'')+
    (hw.models.length?'<div class="panel">'+hw.models.map((m,i)=>'<div class="line"><span class="tile">'+icon('box')+'</span><span class="grow" title="'+e(m.path)+'"><b>'+e(m.name)+'</b><small>'+f(m.size)+' sur disque · environ '+f(m.estimate)+' en mémoire</small></span>'+badge(fits[m.fit])+(hw.active===m.name?btn('stop','Désactiver','stop'):btn('start',activation?'Activation…':'Activer','play','',i,activation||!hw.server||hw.active?'disabled':''))+'</div>').join('')+'</div>':empty('Aucun fichier GGUF détecté','Choisis un fichier local ou dépose-le dans ~/.oscar-ia/models.'))+
    '<div class="section"><h2>Quel modèle choisir ?</h2></div><div class="panel inset"><p>Ordres de grandeur en quantification 4 bits. La mémoire réellement requise varie selon le modèle, le contexte et les autres applications ouvertes.</p>'+
    '<div class="tiers">'+[3,8,14,32,70].map((n,i)=>{const need=[4,8,13,27,56][i];return spec(n+'B · Q4',f(need)+(need<hw.free?' ✓':''))}).join('')+'</div><small>✓ Sous la mémoire disponible estimée. Seul un essai d’inférence confirme le fonctionnement.</small></div>'
}
const agentName=(id,session)=>id==='oscar-system'?'Oscar IA':session?.team.find(t=>t.id===id)?.name||agent(id)?.name||id
function mission(){
  const s=p.sessions[idx],busy=p.sessions[0]?.status==='running'
  const unavailable=!p.demo&&p.team.filter(t=>!available(t))
  const reconnect=unavailable?.length&&!busy
  const title='<div class="heading spread"><div><h1>'+e(p.name)+'</h1><small class="path">'+icon('folder',15)+e(p.root)+'</small></div><div class="row">'+btn('page','Cerveau','brain','','brain')+
    (busy?btn('cancel','Arrêter','stop','danger'):reconnect?btn('reconnect',L('Reconnecter','Reconnect','Opnieuw verbinden'),'key','primary',unavailable[0].id):!p.demo&&p.team.length<2&&p.team[0]?.mode!=='local'?btn('projectWizard','Composer l’équipe','team','primary'):btn('run',p.demo?'Simuler à nouveau':'Lancer la mission','play','primary'))+'</div></div>'
  const brief=(reconnect?'<div class="notice">'+L('Connexion à vérifier','Check the connection','Controleer de verbinding')+' · '+unavailable.map(t=>e(t.name)).join(', ')+'</div>':'')+'<div class="panel inset"><div class="spread row"><h3>'+(p.demo?'Scénario de démonstration':'Mission')+'</h3>'+(!p.demo&&!busy?btn('configure','Modifier','edit','quiet'):'')+'</div><p class="pre">'+e(p.brief)+'</p><div class="row wrap">'+
    p.team.map(a=>'<span class="chip">'+avatar(a.id)+e(a.name)+' <small>'+e(a.model==='default'?accountOf(agent(a.id))?.name||a.model:a.model)+'</small></span>').join('')+
    (!p.team.length?'<small>'+L('Choisis deux IA ou un modèle local pour démarrer.','Choose two AI services or one local model to get started.','Kies twee AI-diensten of één lokaal model om te starten.')+'</small>':'')+'</div></div>'
  if(!s)return title+brief+empty('Prêt à planifier','Oscar affichera ici les candidatures, la répartition des tâches et les contrôles.')
  const select='<select id="session" aria-label="Historique">'+p.sessions.map((v,i)=>'<option value="'+i+'" '+(i===idx?'selected':'')+'>Mission '+(p.sessions.length-i)+' · '+date(v.date)+'</option>').join('')+'</select>'
  const tabs='<div class="tabs">'+[['log','Échanges'],['tasks','Tâches · '+s.tasks.length],['files','Fichiers · '+s.files.length]].map(([k,l])=>btn('tab',l,'',tab===k?'active':'',k)).join('')+'</div>'
  const bar='<div class="section wrap">'+tabs+'<div class="row">'+badge(s.status)+select+'</div></div>'
  const history=idx||s.brief!==p.brief?'<details><summary>Contexte de cette mission</summary><p>'+e(s.brief)+'</p>'+s.team.map(t=>e(t.name)+' · '+e(t.model)).join(' / ')+'</details>':''
  const info=s.summary?'<div class="notice '+(s.status==='error'?'warn':'')+'">'+icon(s.status==='approved'?'check':'activity')+'<span>'+e(s.summary)+'</span></div>':''
  const feed=s.events.slice().reverse().map(v=>'<div class="event">'+avatar(v.agent)+'<div class="grow"><b>'+e(agentName(v.agent,s))+'</b><time>'+new Date(v.time).toLocaleTimeString(locale())+'</time><p class="pre">'+e(v.message)+'</p></div></div>').join('')
  const tasks=s.tasks.map(t=>'<div class="line"><div class="grow"><b>'+e(t.title)+'</b><small>'+e(agentName(t.author,s))+' · Contrôle par '+e(agentName(t.reviewer,s))+'</small></div>'+badge(t.status)+'</div>').join('')
  const files=s.files.length?'<div class="section">'+btn('export','Exporter dans Livrables','download','primary')+'</div>'+(s.output?'<p class="path">'+e(s.output)+'</p>':'')+s.files.map((f,i)=>btn('file',e(f.path),'file','line',i)).join(''):''
  const waiting=idx===0&&p.request?.kind==='plan'?'<div class="notice row spread"><b>'+L('Ton équipe attend ton accord','Your team is waiting for approval','Je team wacht op toestemming')+'</b>'+btn('plan',L('Vérifier le plan','Review plan','Plan controleren'),'team','primary')+'</div>':idx===0&&p.request?'<div class="notice row spread"><b>Étape manuelle · '+e(agentName(p.request.agent,s))+'</b>'+btn('transfer','Afficher la consigne','arrow','primary')+'</div>':''
  const calls=s.calls!=null?'<small class="counter">'+e(s.calls)+' / '+e(s.budget)+' '+L('requêtes','requests','aanvragen')+'</small>':''
  return title+brief+bar+calls+waiting+history+(s.singleModel?'<div class="notice">'+L('Relecture par le même modèle local, dans une requête séparée.','Same local model reviewed in a separate request.','Hetzelfde lokale model controleert in een afzonderlijk verzoek.')+'</div>':'')+info+'<div class="panel">'+(({log:feed,tasks,files})[tab]||empty('En attente',tab==='files'?'Les fichiers approuvés seront proposés ici à la fin de la mission.':'Les résultats apparaîtront ici.'))+'</div>'
}
function nodes(){
  const group=[{id:'p',title:p.name,type:'project',links:[]}]
  for(const n of p.notes){
    const links=p.notes.filter(o=>n.id!==o.id&&n.body.includes('[['+o.title+']]')).map(o=>o.id)
    group.push({id:n.id,title:n.title,type:'note',links:['p',...links]})
  }
  const s=p.sessions[0]
  for(const t of s?.team||p.team)group.push({id:t.id,title:t.name,type:'agent',links:['p']})
  for(const t of s?.tasks||[])group.push({id:t.id,title:t.title,type:'task',links:[t.author,t.reviewer]})
  s?.files.forEach((f,i)=>group.push({id:'f'+i,title:f.path,type:'file',links:['p']}))
  return group
}
function brain(){
  if(!p)return heading('Cerveau partagé','Sélectionne un projet pour ouvrir sa mémoire.')+sbCard()+(base.projects.length?cards(base.projects):empty('Crée ton premier projet','Les notes et les liens appartiennent au dossier du projet.',btn('demo','Découvrir la démo','play')))
  return heading('Cerveau partagé','Relie deux notes en écrivant [[Titre de la note]].',btn('vault','Markdown','download')+btn('note','Nouvelle note','plus','primary'))+sbCard()+
    '<div class="section"><div class="tabs">'+btn('memory','Graphe','graph',noteView==='graph'?'active':'','graph')+btn('memory','Liste · '+p.notes.length,'list',noteView==='list'?'active':'','list')+'</div>'+btn('open','Retour à l’atelier','arrow','quiet',p.id)+'</div>'+
    (noteView==='graph'?'<div class="graph panel"></div>':p.notes.length?'<div class="panel">'+p.notes.map(n=>btn('note','<div class="grow"><b>'+e(n.title)+'</b><small>'+e(n.body.slice(0,125))+'</small></div>'+badge(n.shared?'Partagée':'Privée'),'note','line',n.id)).join('')+'</div>':empty('Aucune note','Ajoute le contexte dont les IA auront besoin.'))
}
function showNote(id){
  const n=p.notes.find(n=>n.id===id)
  modal(n?'Modifier la note':'Nouvelle note','<label>Titre<input id="noteTitle" maxlength="100" value="'+e(n?.title)+'"></label><label>Contenu<textarea rows="9" maxlength="12000" id="noteBody" placeholder="Indique une contrainte ou une décision…">'+e(n?.body)+'</textarea></label><div class="row wrap">'+
    p.notes.filter(o=>o.id!==id).map(o=>btn('link','[['+e(o.title)+']]','','pill',o.id)).join('')+'</div><label class="row"><input type="checkbox" id="share" '+(n?.shared?'checked':'')+'>Inclure dans les prochaines missions</label><small>Les notes cochées seront envoyées aux IA du projet. Limite cumulée de 4 000 caractères.</small>',
    (n?btn('deleteNote','Supprimer','','danger',id):'')+btn('saveNote','Enregistrer','check','primary',id||''))
}
function limits(){
  const old=p.sessions.filter(s=>s.status==='approved'&&s.files.length&&s.files.reduce((n,f)=>n+f.content.length,0)<=10000)
  const max=19+Math.max(2,p.team.length)
  return '<label>'+L('Plafond de requêtes, relectures comprises','Request cap including reviews','Aanvraaglimiet inclusief controles')+'<select id="budget">'+[max,15,10,5].map(x=>'<option>'+x+'</option>').join('')+'</select></label>'+
    '<small>'+L('Au plafond, Oscar interrompt la mission. Ce nombre ne fixe pas un prix maximum.','Oscar stops the mission at this limit. This is not a price cap.','Oscar stopt bij deze limiet. Dit is geen prijsplafond.')+'</small>'+
    '<label class="row"><input type="checkbox" id="reviewPlan">'+L('Me laisser vérifier le plan et les rôles avant la production','Let me review the plan and roles before work starts','Laat mij het plan en de rollen vooraf controleren')+'</label>'+
    (old.length?'<label>'+L('Reprendre les fichiers approuvés','Reuse approved files','Goedgekeurde bestanden hergebruiken')+'<select id="previous"><option value="">'+L('Nouvelle version sans référence','Start from scratch','Opnieuw beginnen')+'</option>'+old.map(s=>'<option value="'+e(s.id)+'">'+date(s.date)+' · '+e(s.files.map(f=>f.path).join(', '))+'</option>').join('')+'</select></label><small>'+L('Leur contenu sera partagé avec l’équipe. Les versions précédentes resteront intactes.','Their contents will be sent to the team. Earlier versions will be preserved.','De inhoud wordt gedeeld met het team. Vorige versies blijven bewaard.')+'</small>':'')
}
function reviewPlan(){
  const req=p.request
  if(req?.kind!=='plan')return
  const select=(label,cls,value)=>'<label class="grow">'+label+'<select class="'+cls+'">'+p.sessions[0].team.map(a=>'<option value="'+e(a.id)+'" '+(a.id===value?'selected':'')+'>'+e(a.name)+'</option>').join('')+'</select></label>'
  return modal(L('Vérifier la répartition','Review assignments','Taakverdeling controleren'),req.tasks.map((t,i)=>
    '<section class="panel inset"><h3>'+ (i+1)+' · '+e(t.title)+'</h3>'+(t.goal?'<p>'+e(t.goal)+'</p>':'')+'<div class="row roleRow" data-task="'+e(t.id)+'">'+
    select(L('Production','Author','Uitvoering'),'author',t.author)+select(L('Contrôle','Reviewer','Controle'),'reviewer',t.reviewer)+'</div></section>').join(''),
    btn('close',L('Plus tard','Later','Later'))+btn('planReply',L('Démarrer la production','Start work','Starten'),'play','primary',req.id),'wide')
}
function showFile(i){
  const f=p.sessions[idx].files[i]
  const current=p.sessions[idx],old=p.sessions.find(x=>x.id===current.previous)?.files.find(x=>x.path===f.path)
  const compare=old?'<div class="compare"><div><h3>'+L('Avant','Before','Voor')+'</h3><pre>'+e(old.content)+'</pre></div><div><h3>'+L('Après','After','Na')+'</h3><pre>'+e(f.content)+'</pre></div></div>':'<pre>'+e(f.content)+'</pre>'
  modal(f.path,compare,btn('close','Fermer'),'wide')
}
function graphClick(n){
  if(n.type==='note')showNote(n.id)
  else if(n.type==='file'){idx=0;showFile(+n.id.slice(1))}
  else if(n.type==='agent'){
    const a=(p.sessions[0]?.team||p.team).find(x=>x.id===n.id)
    modal(n.title,'<p>'+e(a.model)+' · '+e(a.mode)+'</p><small>'+e(p.demo?'Simulation sans connexion externe.':'Participant du projet.')+'</small>',btn('close','Fermer'))
  }else{idx=0;tab=n.type==='task'?'tasks':'log';change('project').catch(error)}
}
function help(){
  modal('Guide de démarrage','<h3>1. Découvrir Oscar</h3><p>La simulation Portfolio photo montre une mission avec trois rôles fictifs, une correction et deux fichiers. Elle ne dépense aucun crédit.</p><h3>2. Préparer tes IA</h3><p>Dans Connexions IA, teste les agents détectés. Les échanges se font dans Oscar. Pour un modèle GGUF, ouvre Oscar Local puis active-le.</p><h3>3. Créer une mission</h3><p>Choisis un dossier et une équipe. Le premier modèle propose un plan. Chaque IA évalue ses compétences et Oscar répartit la production et le contrôle. Deux reprises sont possibles par tâche.</p><h3>4. Conserver et vérifier</h3><p>Seules les notes cochées sont partagées. Les résultats restent dans le dossier du projet. Vérifie le contenu des fichiers avant de les utiliser. Relancer crée une nouvelle mission indépendante.</p><small>Oscar IA · version de test 0.1 · 100 % local si tu choisis exclusivement des modèles hors ligne.</small>',btn('close','Compris','check','primary'))
}
function cliNav(){
  return btn('cliOpen','CLI','cpu','nav','','aria-label="CLI · Genspark GenCode · Muse Code · Manus"')
}
function cliCard(){
  return '<section class="sbCard panel row wrap" translate="no"><span class="tile">'+icon('cpu',23)+'</span><div class="grow"><h3>Genspark · Muse Code · Manus</h3>'+
    '<small>'+L('Vérifie les commandes installées, puis connecte chaque client compatible avec son propre compte.',
      'Check the installed command-line tools, then sign in to each supported client.',
      'Controleer de geïnstalleerde opdrachtregelprogramma’s en meld je aan bij elke ondersteunde client.')+'</small></div>'+
    btn('cliOpen',L('Connexion CLI','CLI setup','CLI-koppeling'),'chev','primary')+'</section>'
}
function sandboxPage(){
  p=base.example
  $('#side').innerHTML='<div class="brand"><img src="logo.svg" alt="">Oscar IA</div><small>SIMULATIONS</small>'+
    btn('sbOpen','Second Brain','secondBrain','nav','','aria-label="Second Brain"')+
    btn('museOpen','Muse · Meta','star','nav','','aria-label="Muse · Meta"')+
    btn('gsOpen','Genspark','graph','nav','','aria-label="Genspark"')+btn('manusOpen','Manus','star','nav','','aria-label="Manus"')+cliNav()
  $('#top').innerHTML='<div class="row">'+icon('lock')+' Essais locaux · Aucun compte connecté</div>'
  view.className='experiments'
  view.innerHTML=heading('Essayer les intégrations','Tous les exemples sont fictifs. Aucun accès à tes projets, aucun appel facturé.')+
    cliCard()+sbCard()+'<section class="sbCard panel row wrap"><span class="tile">'+icon('star',23)+'</span><div class="grow"><h3>Muse · Meta</h3>'+
    '<small>Essaie le chat, les images, la vidéo, la voix et le détourage. Sur l’écran fictif, Muse Wonder propose un geste sans l’exécuter.</small></div>'+
    btn('museOpen','Simuler','play')+'</section>'+gsCard()+manusCard()+
    '<small>Pour le parcours Second Brain, choisis « Brancher votre Second Brain » puis « Utiliser une clé fictive ». Le lien public ouvre le site dans un autre onglet.</small>'
}
function render(){
  if(base.simulation)return sandboxPage()
  if(page==='home'&&$('#idea'))homeDraft=$('#idea').value
  graph?.destroy();graph=null
  frame()
  view.className=page
  view.innerHTML=({home,projects,project:mission,team:teamPage,brain,engine:enginePage,pilot:()=>'',store:()=>''})[page]()
  if(page==='home'){drawArt($('#orb'),'orb');drawArt($('#hills'),'hills')}
  if($('.graph'))graph=window.drawGraph($('.graph'),nodes(),graphClick)
  if(page==='store')window.modelCatalog({container:view,hw,rpc,icon,e,btn,message,error,L,change})
  if(page==='pilot')window.pilotPage({container:view,ai,rpc,icon,btn,e,message,error,team:p?.team||[]})
}
let scanNumber=0
async function refresh(first=false){
  const scan=++scanNumber
  const hardware=rpc('hardware').catch(()=>null)
  const [b,a]=await Promise.all([rpc('init'),rpc('providers'),refreshKeys()])
  base=b;ai=a
  // Show projects immediately, even when discovery takes longer on this computer.
  let timer
  const delay=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),first?230:4600)})
  const result=await Promise.race([hardware,delay])
  clearTimeout(timer)
  if(result){if(scan===scanNumber)hw=result;return}
  hardware.then(info=>{
    if(!info||scan!==scanNumber)return
    hw=info
    if(!dialog.open&&['home','engine'].includes(page)&&!$('#idea')?.matches(':focus'))render()
    if(dialog.open&&$('.setupBox')&&(setup.step===1||setup.id==='oscar'))setupScreen()
  })
}
async function change(k,id){
  close()
  if($('#idea'))homeDraft=$('#idea').value
  if(k==='home'&&page==='home'){$('#idea')?.focus();return}
  if(id){p=await rpc('get',{id});idx=0;tab='log'}
  base=await rpc('init')
  if(k==='team'||k==='engine')await refresh()
  if(p&&['project','brain'].includes(k))p=await rpc('get',{id:p.id})
  page=k;render();$('main').scrollTop=0;poll()
}
function poll(){
  clearTimeout(feedTimer)
  if(!base.live)return
  feedTimer=setTimeout(async()=>{
    try{
      const latest=await rpc('init')
      if(p?.id===base.live && ['brain','project'].includes(page)){
        const before=p.sessions[0],beforeRequest=p.request?.id,fresh=await rpc('get',{id:p.id})
        if(p.id===fresh.id){
          p=fresh
          if((beforeRequest!==p.request?.id||before?.events.length!==p.sessions[0]?.events.length||before?.status!==p.sessions[0]?.status)&&!dialog.open&&idx===0)render()
        }
      }
      base=latest
      if(!base.live){
        if(page==='projects'||page==='project'||page==='brain')render()
        else frame()
        message('Mission terminée. Consulte son bilan dans l’atelier.')
      }
      poll()
    }catch(err){error(err)}
  },550)
}
async function create(d){
  const result=await rpc('create',d)
  if(d.demo)await rpc('run',{id:result.id})
  if(!d.demo&&!d.existing&&base.settings?.defaults?.length){
    const defaults=base.settings.defaults.filter(t=>agent(t.id)?.modes.some(m=>m.id===t.mode))
    await rpc('configure',{id:result.id,brief:result.brief,team:defaults})
  }
  homeDraft='';if($('#idea'))$('#idea').value=''
  await change('project',result.id)
  if(!d.demo&&!d.existing&&!p.team.length)await act('projectWizard')
}
async function act(a,v){
  if(a.startsWith('sb'))return sbAct(a,v)
  if(a.startsWith('oauth')){sbClosed();return oauthAct(a,v)}
  if(a.startsWith('cli'))return cliAct(a,v)
  if(a.startsWith('muse'))return museAct(a,v)
  if(a.startsWith('gs'))return gsAct(a,v)
  if(a.startsWith('manus'))return manusAct(a,v)
  switch(a){
    case 'close':return close()
    case 'page':return change(v)
    case 'quickConnect':return quickConnect()
    case 'agents':return wizard(null,null,3)
    case 'wizard':return wizard()
    case 'connect':return wizard(v)
    case 'reconnect':await refresh();return wizard(agent(v)?v:null,{id:p.id,brief:p.brief,team:p.team})
    case 'projectWizard':return wizard(null,{id:p.id,brief:$('#brief')?.value??p.brief,team:$('#brief')?readTeam():p.team})
    case 'help':return help()
    case 'connections':return change('team')
    case 'open':return change('project',v)
    case 'new':case 'existing':
      homeDraft=$('#brief')?.value??$('#idea')?.value??homeDraft
      return createForm(a==='existing')
    case 'browse':{const path=await rpc('folder');if(path&&$('#root'))$('#root').value=path;return}
    case 'create':return create({name:$('#name')?.value,brief:$('#brief').value,folder:$('#root').value.trim(),existing:v==='yes'})
    case 'suggest':{
      const area=$('#idea')
      area.value=tr(['Crée un site web pour ','Développe une application qui ','Prépare une campagne de communication pour ','Automatise cette tâche répétitive : '][v]);area.focus();return
    }
    case 'demo':{
      const demo=base.projects.find(x=>x.demo&&x.status!=='offline')
      if(demo)return change('project',demo.id)
      return create({demo:true,name:'Portfolio photo · Démo',folder:base.base})
    }
    case 'refresh':await refresh();render();return message('Détection terminée.')
    case 'key':return modal('Clé · '+agent(v).name,'<label>'+e(agent(v).keyEnv)+'<input type="password" id="secret" autocomplete="off" placeholder="Colle ta clé ici"></label>'+rememberChoice(v),btn('forget',keyring.ids.includes(v)?L('Supprimer la clé enregistrée','Delete saved key','Opgeslagen sleutel verwijderen'):'Oublier','','quiet',v)+btn('setKey','Utiliser','key','primary',v))
    case 'forget':case 'setKey':{
      const key=a==='forget'?'':$('#secret').value.trim()
      if(a==='setKey'&&!key)throw Error('Indique une clé.')
      await setCredential(v,key);close();ai=await rpc('providers');render();return message('Connexion mise à jour.')
    }
    case 'probe':return modal('Tester '+agent(v).name,agentConfig(agent(v),null,false)+'<p>Un court message de test sera envoyé au modèle sélectionné. Des frais peuvent s’appliquer.</p>',btn('doProbe','Envoyer le test','activity','primary'))
    case 'doProbe':{
      const entry=readTeam()[0],tag=[entry.id,entry.mode,entry.model].join('|')
      tested.delete(tag)
      let result
      try{
        result=await rpc('probe',{agent:entry,lang:language})
        tested.add(tag)
      }finally{if(page==='team')render()}
      return modal('Réponse reçue','<p>'+e(result)+'</p>',btn('close','Terminé'))
    }
    case 'configure':return configure()
    case 'saveTeam':p=await rpc('configure',{id:p.id,brief:$('#brief').value,team:readTeam()});close();render();return
    case 'run':if(!p.demo)return modal('Lancer la mission ?',(p.team.length===1?'<div class="notice">'+L('Deux rôles sur un même modèle local. La relecture ne sera pas indépendante.','Two roles use the same local model. Review is not independent.','Beide rollen gebruiken hetzelfde lokale model. De controle is niet onafhankelijk.')+'</div>':'')+'<p>Le brief, les notes cochées et les productions seront transmis aux IA sélectionnées. Un client installé peut utiliser un service distant.</p><div class="inset panel">'+p.team.map(t=>'<div class="row">'+avatar(t.id)+e(t.name)+' · '+e(t.model)+' ('+e(t.mode)+')</div>').join('')+'</div><p>'+p.notes.filter(n=>n.shared).length+' note(s) incluse(s). Jusqu’à '+(19+Math.max(2,p.team.length))+' appels potentiellement facturés. Aucun fichier existant ne sera lu par les IA.</p>'+limits()+sbMission(),btn('close','Annuler')+btn('confirm','Lancer','play','primary'))
    // La simulation est locale.
    case 'confirm':await rpc('run',{id:p.id,team:p.team,brief:p.brief,previous:$('#previous')?.value,approvePlan:!!$('#reviewPlan')?.checked,budget:Number($('#budget')?.value)});return change('project',p.id)
    case 'plan':return reviewPlan()
    case 'planReply':{
      const tasks=all('.roleRow').map(row=>({id:row.dataset.task,author:row.querySelector('.author').value,reviewer:row.querySelector('.reviewer').value}))
      if(tasks.some(t=>t.author===t.reviewer))throw Error(L('Sélectionne un contrôleur différent pour chaque auteur.','Choose a different reviewer for each author.','Kies voor elke auteur een andere controleur.'))
      await rpc('planReply',{id:p.id,request:v,tasks})
      return change('project',p.id)
    }
    case 'vault':return modal(L('Exporter vers Obsidian','Export to Obsidian','Exporteren naar Obsidian'),'<p>'+L('Oscar créera un nouveau dossier Markdown dans le projet. Il contiendra toutes les notes, y compris les notes privées, et les bilans des missions.','Oscar will create a new Markdown folder in this project with all notes, including private ones, and mission summaries.','Oscar maakt een nieuwe Markdown-map in je project met alle notities, ook privénotities, en de opdrachtverslagen.')+'</p>',btn('close','Annuler')+btn('vaultSave',L('Créer la copie','Create copy','Kopie maken'),'download','primary'))
    case 'vaultSave':{
      const path=await rpc('vault',{id:p.id})
      return modal(L('Copie prête','Copy ready','Kopie gereed'),'<p>'+L('Ouvre ce dossier comme coffre dans Obsidian.','Open this folder as a vault in Obsidian.','Open deze map als kluis in Obsidian.')+'</p><textarea readonly class="path" rows="3">'+e(path)+'</textarea>',btn('close','Terminé'))
    }
    case 'transfer':{
      const r=p.request
      if(!r)throw Error('Aucun transfert en attente.')
      return modal('Transfert vers '+agentName(r.agent,p.sessions[0]),'<p>Copie la consigne complète dans l’application choisie, puis colle ici la réponse. Vérifie le contexte avant de le transmettre.</p><label>Consigne<textarea readonly id="outgoing" rows="7">'+e(r.prompt)+'</textarea></label>'+btn('copyPrompt','Copier la consigne','note')+'<label>Réponse JSON<textarea id="incoming" rows="6" maxlength="120000"></textarea></label>',btn('reply','Continuer','arrow','primary',r.id),'wide')
    }
    case 'copyPrompt':{
      const t=$('#outgoing');t.focus();t.select()
      if(!document.execCommand('copy'))message('Utilise ⌘C ou Ctrl+C pour copier la sélection.')
      else message('Consigne copiée.')
      return
    }
    case 'reply':await rpc('reply',{id:p.id,request:v,answer:$('#incoming').value});close();return change('project',p.id)
    case 'cancel':await rpc('cancel',{id:p.id});return message('Arrêt demandé.')
    case 'tab':tab=v;render();return
    case 'export':p=await rpc('export',{id:p.id,session:p.sessions[idx].id});render();return message('Copie créée dans un nouveau sous-dossier.')
    case 'file':return showFile(+v)
    case 'memory':noteView=v;render();return
    case 'note':return showNote(v)
    case 'link':{const t=$('#noteBody');t.setRangeText('[['+p.notes.find(n=>n.id===v).title+']]',t.selectionStart,t.selectionEnd,'end');t.focus();return}
    case 'saveNote':p=await rpc('note',{id:p.id,noteId:v,title:$('#noteTitle').value,body:$('#noteBody').value,shared:$('#share').checked});close();render();return
    case 'deleteNote':return modal('Supprimer cette note ?','Les liens vers cette note resteront en texte libre.',btn('close','Annuler')+btn('remove','Supprimer','','danger',v))
    case 'remove':p=await rpc('removeNote',{id:p.id,noteId:v});close();render();return
    case 'scanFolder':{
      const path=await rpc('folder',{models:v!==''?hw?.external?.[Number(v)]:''})
      if(!path)return
      const inWizard=dialog.open&&!!$('.setupBox')
      await rpc('modelFolder',{path})
      await refresh()
      render()
      if(inWizard&&dialog.open)setupScreen()
      if(!hw?.models.length)message(L('Aucun modèle utilisable trouvé. Choisis un dossier GGUF ou le dossier models d’Ollama.','No usable model found. Choose a GGUF folder or the Ollama models directory.','Geen bruikbaar model gevonden. Kies een GGUF-map of de map models van Ollama.'))
      return
    }
    case 'addModel':return modal('Ajouter un GGUF','<label>Chemin du fichier<div class="row"><input id="path" placeholder="/…/modele.gguf">'+btn('browseModel','Parcourir','folder')+'</div></label><p>Le modèle reste à son emplacement. Utilise uniquement des fichiers de confiance.</p>',btn('register','Ajouter','check','primary'))
    case 'browseModel':{const path=await rpc('gguf');if(path&&$('#path'))$('#path').value=path;return}
    case 'register':await rpc('register',{path:$('#path').value});return change('engine')
    case 'start':{
      const m=hw.models[v]
      if(m.fit!=='good')return modal('Vérifier la mémoire','<p>La mémoire disponible peut être insuffisante. Ferme les applications inutilisées avant de continuer.</p>',btn('close','Annuler')+btn('activate','Essayer','play','primary',v))
    }
    case 'activate':case 'stop':{
      close();activation=true
      const path=hw.models[v]?.path
      render()
      try{await rpc(a==='stop'?'stop':'start',{path});await refresh()}
      finally{activation=false;if(page==='engine')render()}
      return message(a==='stop'?'Modèle désactivé.':'Modèle actif. Teste-le dans Connexions IA.')
    }
  }
}
document.addEventListener('click',async ev=>{
  const b=ev.target.closest('button[data-do]')
  if(!b||b.disabled)return
  b.disabled=true
  try{await act(b.dataset.do,b.dataset.val)}catch(err){error(err)}
  finally{b.disabled=false}
})
document.addEventListener('change',ev=>{
  const el=ev.target
  if(el.closest('.roleRow')){
    const row=el.closest('.roleRow'),other=row.querySelector(el.classList.contains('author')?'.reviewer':'.author')
    if(other.value===el.value)other.value=[...other.options].find(o=>o.value!==el.value).value
  }
  if(el.id==='session'){idx=+el.value;tab='log';render()}
  if(el.classList.contains('model')&&el.closest('.agentconfig')){
    const row=el.closest('.agentconfig'),a=agent(row.dataset.id)
    const m=a.modes.find(x=>x.id===row.querySelector('.protocol').value)
    row.querySelector('.mode-detail').textContent=modeDetail(a,m,el.value.trim())
  }
  if(el.classList.contains('protocol')){
    const row=el.closest('.agentconfig'),a=agent(row.dataset.id),m=a.modes.find(x=>x.id===el.value)
    const check=row.querySelector('input[type=checkbox]')
    row.outerHTML=agentConfig(a,{mode:m.id,model:m.defaultModel},!!check,!!check?.checked)
  }
})
window.addEventListener('resize',()=>{if(page==='home'){drawArt($('#orb'),'orb');drawArt($('#hills'),'hills')}})
document.addEventListener('keydown',ev=>{
  if((ev.metaKey||ev.ctrlKey)&&ev.key==='Enter'&&ev.target.id==='idea'&&!dialog.open)act('new').catch(error)
})
refresh(true).then(()=>{
  language=base.settings?.lang||language
  document.documentElement.lang=language
  render();poll()
  if(!base.settings?.done)wizard()
}).catch(err=>{view.innerHTML=empty('Ouverture impossible',err.message||err)})
