'use strict'

// The modal never reads the current project, notes, API keys or provider status.
const {museAct,museClosed,museTeamNotice}=(()=>{
  let state
  const museTeamNotice=team=>team.some(t=>t.id==='muse'&&!agent(t.id))?
    '<p class="notice">'+L('Muse est limité à la simulation. Enregistrer une équipe sans Muse le retirera de cette équipe.',
      'Muse is simulation-only. Saving a team without Muse will remove it from this team.',
      'Muse werkt alleen als simulatie. Als je een team zonder Muse opslaat, verdwijnt Muse uit dat team.')+'</p>':''
  const label=kind=>({
    chat:L('Discussion','Chat','Gesprek'),image:L('Image','Image','Beeld'),video:L('Vidéo','Video','Video'),
    transcribe:L('Transcription','Transcription','Transcriptie'),realtime:L('Voix en direct','Live voice','Spraak'),
    computer:L('Écran fictif','Mock screen','Fictief scherm'),sam:L('Détourage','Segmentation','Segmentatie')
  })[kind]
  const kinds=['chat','image','video','transcribe','realtime','sam','computer']
  const money=n=>n.toLocaleString(locale(),{minimumFractionDigits:2,maximumFractionDigits:8})+' USD'
  const closed=()=>btn('close',L('Fermer','Close','Sluiten'),'','quiet')
  const offline=()=>'<div class="muOffline">'+icon('lock',15)+L('Simulation hors ligne · Aucun envoi à Meta, aucune facturation.',
    'Offline simulation · Nothing sent to Meta, no charges.',
    'Offline simulatie · Niets naar Meta verzonden, geen kosten.')+'</div>'
  const show=(body,buttons)=>modal('Muse · Meta','<div class="muBody" translate="no">'+offline()+body+'</div>',buttons,'muDialog')
  const active=x=>state===x && dialog.open
  const call=(x,name,params={})=>rpc(name,{session:x.session,...params})
  function museClosed(){
    const x=state
    state=null
    if(x?.session)call(x,'museClose').catch(()=>{})
  }
  const opts=(id,title,list,selected)=>'<label>'+title+'<select id="mu'+id+'">'+list.map(item=>{
    const [value,name]=Array.isArray(item)?item:[item,item]
    return '<option value="'+e(value)+'"'+(selected===value?' selected':'')+'>'+e(name)+'</option>'
  }).join('')+'</select></label>'
  const check=(id,text)=>'<label class="muCheck"><input type="checkbox" id="mu'+id+'">'+text+'</label>'
  const extra=()=>L('Silences compris. Délégation désactivée. Si elle était activée, les jetons du modèle délégué et chaque requête Web (0,0025 USD) seraient facturés en supplément.',
    'Silence counts. Delegation is off. With delegation, model tokens and each web query (0.0025 USD) would be billed separately.',
    'Stilte telt mee. Delegatie staat uit. Bij delegatie komen modeltokens en elke webzoekopdracht (0,0025 USD) er apart bij.')
  const models=()=>['muse-spark-1.3','muse-spark-1.2','muse-spark-1.1','muse-ember-1.1','muse-ember-1.0',
    ['muse-wonder-1.0','muse-wonder-1.0 · '+L('aperçu','preview','preview')]]
  function controls(x){
    const d=x.form||{},model=L('Modèle','Model','Model'),input=L('Source fictive','Fictional input','Fictieve bron')
    const none=['none',L('Aucune','None','Geen')]
    switch(x.kind){
      case 'chat':return opts('Model',model,models(),d.model)+
        opts('Output',L('Jetons de sortie max.','Max output tokens','Max. uitvoertokens'),[512,1024,2048,4096],d.maxOutput)+
        opts('Attachment',input,[none,['image',label('image')],['pdf','PDF'],['video',label('video')],['audio','Audio']],d.attachment)
      case 'image':return opts('Model',model,['muse-image-2.0','muse-image-1.0'],d.model)+
        opts('Size',L('Format','Size','Formaat'),['auto','1024x1024','1080x1920','1080x1350','1920x1080','1280x720','720x1280'],d.size)+
        opts('N',L('Quantité','Count','Aantal'),[1,2,3,4,5,6,7,8,9,10],d.n)+
        opts('Source',input,[none,['edit',L('Retouche · 1 image','Edit · 1 image','Bewerken · 1 beeld')]],d.source)
      case 'video':return opts('Ratio','Format',['9:16','16:9','4:3','3:4','1:1','21:9'],d.ratio)+
        opts('Duration',L('Durée (s)','Duration (s)','Duur (s)'),Array.from({length:27},(_,i)=>i+4),d.duration||10)+
        opts('Source',input,[none,['edit',L('Modifier · 6 s','Edit · 6 s','Bewerken · 6 s')],['continue',L('Prolonger · 6 s','Continue · 6 s','Vervolg · 6 s')]],d.source)
      case 'sam':return opts('Source',input,[['image',label('image')],['video',label('video')+' · 24 '+L('images','frames','frames')]],d.source)
      default:return ''
    }
  }
  function info(k){
    return ({
      chat:L('Message seul par défaut. Tu peux reprendre certains échanges et tester une pièce jointe fictive. Aucun outil ni recherche Web.',
        'Only the current message by default. Choose past exchanges or a fictional attachment. No tools or web search.',
        'Standaard alleen dit bericht. Kies eerdere uitwisselingen of een fictieve bijlage. Geen tools of webzoekopdrachten.'),
      image:L('Création ou retouche · 0,01 USD par image retournée. Image 1 utilise uniquement les proportions.',
        'Generate or edit · 0.01 USD per returned image. Image 1 uses only the aspect ratio.',
        'Maken of bewerken · 0,01 USD per ontvangen beeld. Image 1 gebruikt alleen de verhouding.'),
      video:L('Muse Video 2 · 720p, 24 i/s. Chaque seconde générée et chaque seconde en entrée coûtent 0,08 USD. Meta conserve le rendu 30 jours. La rétention zéro ne couvre pas la vidéo.',
        'Muse Video 2 · 720p, 24 fps. Each input and output second costs 0.08 USD. Meta keeps completed video for 30 days. Zero retention does not cover video.',
        'Muse Video 2 · 720p, 24 fps. Elke seconde in- en uitvoer kost 0,08 USD. Meta bewaart het resultaat 30 dagen. Geen nulretentie voor video.'),
      transcribe:L('Muse Voice Transcribe · 12 s de son fictif à 0,18 USD par heure. Aucun accès au micro.',
        'Muse Voice Transcribe · 12 s of fictional audio at 0.18 USD/hour. No microphone access.',
        'Muse Voice Transcribe · 12 s fictieve audio voor 0,18 USD per uur. Geen microfoontoegang.'),
      realtime:L('Muse Realtime Voice · 12 s fictives à 0,02 USD/min. Micro coupé.',
        'Muse Realtime Voice · 12 simulated seconds at 0.02 USD/min. No microphone.',
        'Muse Realtime Voice · 12 fictieve seconden voor 0,02 USD/min. Geen microfoon.')+' '+extra(),
      computer:L('Muse Wonder · Démo d’une proposition sur une maquette. Aucune capture, aucune action. Hypothèse de 1 000 jetons en entrée et 512 en sortie pour un tour.',
        'Muse Wonder · A proposal on a mock screen. No capture or execution. Assumes 1,000 input and 512 output tokens for one turn.',
        'Muse Wonder · Een voorstel op een fictief scherm. Geen opname of uitvoering. Aanname per beurt van 1.000 invoer- en 512 uitvoertokens.'),
      sam:L('SAM 3.1 · Outil complémentaire de Meta. 0,0025 USD par image ou 0,0002 USD par image vidéo, minimum de 50 pour une vidéo.',
        'SAM 3.1 · Separate Meta tool. 0.0025 USD per image or 0.0002 USD per video frame, 50 frames minimum.',
        'SAM 3.1 · Extra Meta-tool. 0,0025 USD per beeld of 0,0002 USD per videoframe, minstens 50 frames.')
    })[k]
  }
  function history(x){
    if(x.kind!=='chat'||!x.turns.length)return ''
    return '<fieldset><legend>'+L('Reprendre le texte des échanges cochés','Reuse text from selected exchanges','Tekst van gekozen gesprekken hergebruiken')+'</legend>'+
      x.turns.map(t=>'<label class="muTurn"><input type="checkbox" name="muTurn" value="'+e(t.id)+'"><span><b>'+e(t.prompt)+'</b><small>'+e(t.answer)+'</small></span></label>').join('')+'</fieldset>'
  }
  function form(x){
    const k=x.kind,voice=k==='transcribe'||k==='realtime'
    const modes=kinds.map(id=>btn('museMode',label(id),'',id===k?'muOn':'',id,'aria-pressed="'+(k===id)+'"')).join('')
    const title=k==='sam'?L('Objet à isoler','Object to segment','Te isoleren object'):k==='chat'?L('Ton message','Message','Jouw bericht'):L('Description','Description','Beschrijving')
    const prompt=k==='computer'?'<div class="muScreen"><span>'+L('Aperçu','Preview','Voorbeeld')+'</span></div>':voice?'<blockquote>« Quel format choisir pour une vidéo verticale ? »</blockquote>':
      '<label>'+title+'<textarea id="muPrompt" spellcheck="false" autocomplete="off" rows="3" maxlength="'+(k==='chat'?8000:k==='sam'?80:4000)+'" placeholder="'+
      (k==='sam'?L('Vélo rouge','Red bike','Rode fiets'):L('Utilise un exemple sans données personnelles.','Use a fictional example.','Gebruik een fictief voorbeeld.'))+'">'+e(x.form?.prompt)+'</textarea></label>'
    show('<div class="muTabs">'+modes+'</div><small>'+info(k)+'</small>'+history(x)+prompt+'<div class="muFields">'+controls(x)+'</div>'+
      '<small>'+L('Utilise uniquement des exemples fictifs. Aucun accès au projet ou à Second Brain. Fermer efface la discussion simulée.',
        'Use fictional examples only. No project or Second Brain access. Closing clears the simulated chat.',
        'Gebruik alleen fictieve voorbeelden. Geen toegang tot het project of Second Brain. Sluiten wist het simulatiegesprek.')+'</small>',
      closed()+btn('musePreview',L('Vérifier le contenu et le coût','Review content and cost','Inhoud en kosten controleren'),'arrow','primary'))
  }
  function spec(kind){
    const val=name=>$('#mu'+name).value
    if(kind==='transcribe'||kind==='realtime'||kind==='computer')return {kind}
    const prompt=val('Prompt').trim()
    if(!prompt)throw Error(L('Indique un texte fictif.','Enter a fictional example.','Voer een fictief voorbeeld in.'))
    if(kind==='chat')return {kind,prompt,model:val('Model'),maxOutput:Number(val('Output')),attachment:val('Attachment'),
      turns:all('[name=muTurn]:checked').map(i=>i.value)}
    const source=val('Source')
    if(kind==='image')return {kind,prompt,source,model:val('Model'),size:val('Size'),n:Number(val('N'))}
    if(kind==='video')return {kind,prompt,source,ratio:val('Ratio'),duration:Number(val('Duration'))}
    return {kind,prompt,source}
  }
  function review(x){
    const {kind,path,body,cost:c}=x.preview
    const voice=kind==='realtime',session=voice?L('Session seule','Session only','Alleen sessie'):L('Estimation','Estimate','Schatting')
    const formula=kind==='video'?'('+c.outputSeconds+' s + '+c.inputSeconds+' s) × '+money(.08)+'/s':
      kind==='chat'?L('Jetons estimés en entrée','Estimated input tokens','Geschatte invoertokens')+' ≈ '+c.inputTokens+' · '+L('Sortie max.','Max output','Max. uitvoer')+' '+c.maxOutput:''
    const note=kind==='chat'?L('Estimation locale non garantie, hors cache. Hypothèse de jetons pour le média fictif',
      'Indicative local estimate without caching. Assumed tokens for fictional media',
      'Lokale indicatie zonder cache. Veronderstelde tokens voor fictieve media')+' · '+c.mediaTokens:info(kind)
    show('<div class="muQuote"><div><small>'+session+'</small><strong>'+money(c.usd)+'</strong></div><b>'+
        formula+'</b></div>'+
      '<p class="muDetail">'+note+'</p><div><b>Meta · '+label(kind)+'</b><small>'+
      (voice?'WSS ':'POST ')+e('api.meta.ai'+path)+'</small></div>'+
      '<pre dir="ltr">'+e(JSON.stringify(body,null,2))+'</pre>'+
      check('Content',L('Je valide ce contenu pour la simulation.','I approve this content for simulation.','Ik bevestig deze simulatie-inhoud.'))+
      check('Cost',voice?L('Je comprends le coût de session et les éventuels suppléments.','I understand session charges and possible extras.','Ik begrijp de sessiekosten en mogelijke toeslagen.'):
        L('J’ai vérifié le coût estimé.','I reviewed the estimated cost.','Ik heb de geschatte kosten gecontroleerd.'))+
      '<small>'+L('Aperçu valable 5 minutes pour un seul essai.','Preview valid for one trial within 5 minutes.','Voorbeeld 5 minuten geldig voor één poging.')+'</small>',
      btn('museEdit',L('Modifier','Edit','Wijzigen'),'','quiet')+btn('museCommit',L('Simuler','Simulate','Simuleren'),'play','primary','','disabled'))
  }
  function result(x,r){
    let text,more=''
    if(x.kind==='video'){
      const ready=r.status==='completed'
      text=r.bytes?L('Téléchargement simulé. Signature MP4 vérifiée, aucun fichier créé.','Simulated download. MP4 signature checked, no file created.','Download gesimuleerd. MP4-signatuur gecontroleerd, geen bestand aangemaakt.'):
        ({queued:L('En attente','Queued','In wachtrij'),in_progress:L('Rendu en cours','Rendering','Bezig'),completed:L('Rendu simulé terminé','Mock rendering complete','Simulatie voltooid'),failed:L('Échec','Failed','Mislukt')})[r.status]
      if(r.status&&r.status!=='failed')more=ready?btn('museDownload',L('Simuler le téléchargement','Simulate download','Download simuleren'),'download','primary'):
        btn('musePoll',L('Vérifier l’état','Check status','Status controleren'),'refresh','primary')
    }else if(x.kind==='computer'){
      text=L('Proposition fictive de clic sur « Aperçu ». Oscar s’arrête ici. Aucun clic exécuté.',
        'Mock proposal to click “Preview”. Oscar stops here. No click executed.',
        'Fictief klikvoorstel voor “Voorbeeld”. Oscar stopt hier. Geen klik uitgevoerd.')
    }else if(r.turn){
      x.turns.push(r.turn)
      if(x.turns.length>12)x.turns.shift()
      x.form={model:x.form.model,maxOutput:x.form.maxOutput}
      return form(x)
    }else text=r.text||r.count+' '+(x.kind==='sam'?L('objets fictifs identifiés','simulated objects detected','fictieve objecten herkend'):
      L('image(s) simulée(s). Aucun fichier créé.','simulated image(s). No file created.','gesimuleerde afbeelding(en). Geen bestand aangemaakt.'))
    show('<h3>'+label(x.kind)+'</h3><p role="status">'+e(text)+'</p>',
      closed()+btn('museReset',L('Nouvel essai','Try again','Opnieuw'),'','quiet')+more)
  }
  async function museAct(a,v){
    if(a==='museOpen'){
      museClosed()
      const x=state={kind:'chat',turns:[],busy:true}
      show('',closed())
      const s=await rpc(a,{simulation:true})
      if(!active(x))return rpc('museClose',{session:s.session})
      x.session=s.session;x.busy=false
      return form(x)
    }
    const x=state
    if(!x||!active(x)||x.busy)return
    x.busy=true
    try{
      if(a==='museMode'||a==='museReset'){
        if(x.preview||a==='museMode'&&!kinds.includes(v))return
        if(a==='museMode')x.kind=v
        x.form=null
        return form(x)
      }
      if(a==='musePreview'&&!x.preview){
        x.form=spec(x.kind)
        const d=await call(x,a,x.form)
        if(!active(x))return
        x.preview=d
        return review(x)
      }
      if(a==='museEdit'&&x.preview){
        await call(x,'museDiscard',{ref:x.preview.ref})
        x.preview=null
        if(active(x))form(x)
        return
      }
      if(a==='museCommit'&&x.preview){
        if(!$('#muContent')?.checked||!$('#muCost')?.checked)return
        const {ref,cost:{usd,scope}}=x.preview
        x.preview=null
        const r=await call(x,a,{ref,usd,scope,confirmedContent:true,confirmedCost:true})
        if(active(x))result(x,r)
      }else if(a==='musePoll'||a==='museDownload'){
        const r=await call(x,a)
        if(active(x))result(x,r)
      }
    }catch(err){
      if(!active(x))return
      if(a==='musePreview')throw err
      show('<p role="alert">'+e(err.message)+'</p>',closed()+btn('museReset',L('Recommencer','Try again','Opnieuw')))
    }finally{x.busy=false}
  }
  document.addEventListener('change',ev=>{
    if(!state?.preview||!['muContent','muCost'].includes(ev.target.id))return
    $('[data-do=museCommit]').disabled=!$('#muContent').checked||!$('#muCost').checked
  })
  return {museAct,museClosed,museTeamNotice}
})()
