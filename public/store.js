;(() => {
  'use strict'
  const GiB=1024**3
  const clamp=x=>Math.max(0,Math.min(1,x))
  const safe=x=>Number.isFinite(+x)&&+x>0?+x:0
  const norm=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim()
  const waveArt=()=>{
    // A ribbon made of contour lines, with no external image or library.
    let curves=''
    for(let i=0;i<48;i++){
      const t=i/47
      const d='M-14 '+(30+t*80)+' C130 '+(-70+250*t)+' 196 '+(238-120*t)+' 305 '+(65+68*t)+' S450 '+(-92+240*t)+' 556 '+(133-100*t)
      curves+='<path d="'+d+'" stroke-width="'+(.62+t*.28)+'" opacity="'+(.25+.55*Math.sin(t*Math.PI))+'"/>'
    }
    return '<svg class="ms-waves" aria-hidden="true" viewBox="0 0 510 168" preserveAspectRatio="none" fill="none">'+
      '<defs><linearGradient id="ms-ribbon"><stop stop-color="#8271e0"/><stop offset=".44" stop-color="#a983ff"/><stop offset=".72" stop-color="#78c5f9"/><stop offset="1" stop-color="#b497ff"/></linearGradient>'+
      '<radialGradient id="ms-flare"><stop stop-color="#664bde" stop-opacity=".36"/><stop offset="1" stop-color="#392378" stop-opacity="0"/></radialGradient></defs>'+
      '<ellipse cx="314" cy="82" rx="245" ry="155" fill="url(#ms-flare)"/><g stroke="url(#ms-ribbon)">'+curves+'</g></svg>'
  }
  function symbol(type) {
    let paths=''
    for(let i=0;i<14;i++){
      const t=i/13
      const line=type==='code'
        ? '<rect x="14" y="14" width="36" height="36" rx="'+(3+8*t)+'" transform="rotate('+(8+i*3)+' 32 32) scale('+(1-.36*t)+') translate('+(11*t)+' '+(11*t)+')"/>'
        : type==='reasoning'
          ? '<path transform="rotate('+(i*360/14)+' 32 32)" d="M32 9 Q48 17 32 26 Q21 16 32 9 Z"/>'
          : '<ellipse cx="32" cy="32" rx="22" ry="9" transform="rotate('+(i*12.857)+' 32 32)"/>'
      paths+='<g opacity="'+(.47+.46*t)+'">'+line+'</g>'
    }
    return '<svg class="ms-symbol" viewBox="0 0 64 64" aria-hidden="true" fill="none" stroke="var(--ms-hue)" stroke-width="1">'+paths+'</svg>'
  }
  const glyph=path=>'<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="'+path+'"/></svg>'
  const external=glyph('M6 18 18 6M7 6h11v11')
  const search=glyph('M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0M15 15l6 6')
  const meter=ratio=>'<div class="ms-meter" aria-hidden="true"><span style="width:'+(clamp(ratio)*100)+'%"></span></div>'

  window.modelCatalog = function modelCatalog({container,hw,rpc,icon,e,L,change,error}) {
    // All listeners and selectors belong to this mount. Navigation discards it.
    const host=document.createElement('section')
    host.className='os-store'
    host.setAttribute('translate','no')
    container.replaceChildren(host)
    const $=q=>host.querySelector(q)
    const fmt=new Intl.NumberFormat(L('fr-BE','en-GB','nl-BE'),{maximumFractionDigits:2})
    const gib=n=>fmt.format(safe(n))+' '+L('Gio','GiB','GiB')
    const bytes=n=>n<GiB*.1?fmt.format(safe(n)/1024**2)+' '+L('Mio','MiB','MiB'):gib(n/GiB)
    const usage={all:L('Tous','All','Alle'),general:L('Généraliste','General','Algemeen'),code:'Code',reasoning:L('Raisonnement','Reasoning','Redeneren')}
    const kind=m=>['code','reasoning'].includes(m.usage)?m.usage:'general'
    const fit=m=>['good','tight','bad'].includes(m.fit)?m.fit:'unknown'
    const choices={good:L('Recommandé','Recommended','Aanbevolen'),tight:L('Mémoire juste','Limited memory','Weinig geheugen'),bad:L('Déconseillé','Not recommended','Afgeraden'),unknown:L('À vérifier','Check required','Te controleren')}
    const order={good:0,tight:1,unknown:2,bad:3}
    const free=safe(hw?.free),ram=safe(hw?.ram)
    const openEngine=L('Gérer mes modèles','Manage my models','Mijn modellen beheren')
    const back=L('Annuler','Cancel','Annuleren')
    const source=L('Source et licence','Source and license','Bron en licentie')
    const retry=L('Réessayer','Retry','Opnieuw proberen')
    const downloading=L('Téléchargement en cours','Downloading','Bezig met downloaden')
    const loading=L('Lecture du catalogue…','Loading catalog…','Catalogus laden…')
    const disk=L('Sur disque','Disk space','Schijfruimte')
    const memory=L('RAM estimée','Estimated RAM','Geschatte RAM')
    const searchText=L('Rechercher un modèle…','Search models…','Model zoeken…')
    const compatible=L('Recommandés uniquement','Recommended only','Alleen aanbevolen')
    const rank=L('Meilleure compatibilité','Best fit','Beste match')
    const btn=(action,text,cls='',attrs='')=>'<button type="button" class="'+cls+'" data-store="'+action+'" '+attrs+'>'+text+'</button>'
    const alertText=err=>e(err?.message||String(err))
    let models=[],current='all',progress={status:'idle'},timer=null,epoch=0,busy=false,chosen=null

    const scan=L('Analyser à nouveau','Scan again','Opnieuw scannen')
    host.innerHTML='<div class="ms-head"><h1>'+L('Catalogue de modèles','Model catalog','Modelcatalogus')+'</h1><div class="row">'+btn('scan',icon('refresh',17),'square','aria-label="'+scan+'" title="'+scan+'"')+btn('manage',icon('cpu',17)+openEngine)+'</div></div>'+
      '<div class="ms-banner"></div><div class="ms-transfer" hidden></div>'+
      '<div class="ms-controls" hidden><div class="ms-actions"><div class="tabs">'+Object.keys(usage).map(k=>btn('usage',usage[k],k==='all'?'active':'','data-kind="'+k+'" aria-pressed="'+(k==='all')+'"')).join('')+'</div>'+
      '<label class="ms-search">'+search+'<input type="search" placeholder="'+searchText+'" aria-label="'+searchText+'" maxlength="100"></label></div>'+
      '<div class="ms-sort"><small aria-live="polite"></small><label><input type="checkbox">'+compatible+'</label><select aria-label="'+L('Trier les modèles','Sort models','Modellen sorteren')+'">'+
      '<option value="fit">'+rank+'</option><option value="size">'+L('Taille croissante','Smallest first','Kleinste eerst')+'</option><option value="ram">'+L('RAM croissante','Lowest RAM first','Minste RAM eerst')+'</option><option value="name">'+L('Nom','Name','Naam')+' · A–Z</option></select></div></div>'+
      '<div class="ms-list"><div class="ms-summary">'+loading+'</div></div>'+
      '<p class="ms-footnote">'+L('Les tailles sont approximatives. Le besoin en mémoire varie avec le contexte et les applications ouvertes. Teste le modèle dans Oscar Local pour vérifier son fonctionnement.','Sizes are approximate. Memory needs depend on context length and other open apps. Test the model in Oscar Local to check that it runs.','De groottes zijn bij benadering. Het geheugengebruik hangt af van de contextlengte en andere geopende apps. Test het model in Oscar Local om te controleren of het werkt.')+'</p>'+
      '<dialog class="ms-dialog" aria-labelledby="ms-confirm-heading"></dialog>'
    const modal=$('.ms-dialog'),query=$('input[type=search]'),filter=$('input[type=checkbox]'),sort=$('select'),panel=$('.ms-transfer')
    const summary=(heading,body,action='')=>'<div class="ms-summary"><h3>'+heading+'</h3><p>'+body+'</p>'+action+'</div>'
    function renderHardware(){
      const count=models.filter(m=>fit(m)==='good').length
      const title=count===0?L('Aucun modèle recommandé','No recommended models','Geen aanbevolen modellen'):
        count===1?L('1 modèle recommandé','1 recommended model','1 aanbevolen model'):
          count+' '+L('modèles recommandés','recommended models','aanbevolen modellen')
      const detail=free?(count?L('Ces modèles laissent une marge pour tes autres applications.','These models leave some room for your other apps.','Deze modellen laten ruimte voor je andere apps.'):L('Ferme quelques applications puis relance l’analyse.','Close some apps, then run the scan again.','Sluit enkele apps en scan opnieuw.')):
        L('Mémoire disponible inconnue. Vérifie la configuration avant de choisir.','Available memory is unknown. Check your hardware before choosing.','Beschikbaar geheugen onbekend. Controleer je hardware voor je kiest.')
      $('.ms-banner').innerHTML='<div class="ms-hero">'+waveArt()+'<div class="ms-hardware">'+icon('cpu',16)+e(hw?.cpu||L('Cet ordinateur','This computer','Deze computer'))+(ram?' · '+gib(ram)+' RAM':'')+'</div><h2>'+title+'</h2><p>'+detail+'</p>'+
        (free&&ram?'<div class="ms-metric">'+meter(free/ram)+'<span><b>'+gib(free)+'</b> '+L('disponibles selon l’estimation','estimated available','naar schatting beschikbaar')+'</span></div>':'')+'</div>'
    }
    function heading(m){
      const k=kind(m)
      const quant=String(m.file).match(/(?:^|[-_.])(I?Q\d[\dA-Z_]*)(?:[.-]|$)/i)?.[1]?.toUpperCase()
      const params=m.params&&!m.name.includes(m.params.replace(' · ',' '))?' · '+e(m.params):''
      return '<div class="ms-cardhead ms-'+k+'">'+'<span class="familyMark">'+(window.brandIcon(/qwen/i.test(m.name)?'qwen':/deepseek/i.test(m.name)?'deepseek':/mistral/i.test(m.name)?'mistral':/llama/i.test(m.name)?'meta':'')||symbol(k))+'</span>'+'<div><h3>'+e(m.name)+'</h3><small><span class="ms-usage">'+usage[k]+'</span>'+
        params+' · '+e(quant||'GGUF')+'</small></div></div>'
    }
    function card(m){
      const attr='data-idx="'+models.indexOf(m)+'"'
      const running=progress.status==='downloading'
      const active=running&&m.id===progress.id
      const label=L('Télécharger','Download','Downloaden')+' '+e(m.name)+' · '+gib(m.size)
      const button=m.installed?btn('manage',icon('check',15)+L('Installé','Installed','Geïnstalleerd')+icon('chev',13),'ms-installed','title="'+openEngine+'"'):
        btn('details',icon('download',15)+(active?L('En cours…','Downloading…','Bezig…'):gib(m.size)),'',attr+' aria-label="'+label+'" title="'+label+'" '+(running||busy?'disabled':''))
      const capacity=free||ram
      return '<article class="ms-item ms-'+fit(m)+(active?' ms-active':'')+'">'+heading(m)+'<div><div class="ms-stats"><small>'+memory+' · <b>'+gib(m.estimate)+'</b></small><span class="ms-fit">'+choices[fit(m)]+'</span></div>'+
        (capacity?meter(safe(m.estimate)/capacity):'')+'</div><footer>'+
        btn('source',e(m.license||source)+external,'ms-link',attr+' title="'+source+' · '+e(m.repo)+'" aria-label="'+source+' · '+e(m.name)+'"')+button+'</footer></article>'
    }
    function renderList(){
      const terms=norm(query.value).split(/\s+/)
      const list=models.filter(m=>(current==='all'||kind(m)===current)&&(!filter.checked||fit(m)==='good')&&
        terms.every(term=>norm([m.name,m.params,m.file,m.repo,m.license,usage[kind(m)]].join(' ')).includes(term)))
      const byName=(a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})
      const cmp={name:byName,size:(a,b)=>a.size-b.size,ram:(a,b)=>a.estimate-b.estimate,
        fit:(a,b)=>order[fit(a)]-order[fit(b)]||a.estimate-b.estimate}
      list.sort((a,b)=>(cmp[sort.value]||cmp.fit)(a,b)||byName(a,b))
      $('.ms-sort small').textContent=list.length===1?L('1 modèle','1 model','1 model'):list.length+' '+L('modèles','models','modellen')
      $('.ms-list').innerHTML=list.map(card).join('')||summary(L('Aucun résultat','No matches','Geen resultaten'),
        L('Essaie une autre recherche ou désactive un filtre.','Try another search or remove a filter.','Probeer een andere zoekterm of schakel een filter uit.'),
        btn('clear',L('Réinitialiser les filtres','Reset filters','Filters wissen')))
    }
    function confirmDownload(m) {
      if(!m||m.installed||busy||progress.status==='downloading')return
      chosen=m
      const row=(k,v)=>'<dt>'+k+'</dt><dd>'+v+'</dd>'
      const warning=fit(m)!=='good'?'<p class="ms-warning">'+L('Ce modèle risque de manquer de mémoire sur cet ordinateur.','This computer might not have enough memory for this model.','Deze computer heeft mogelijk onvoldoende geheugen voor dit model.')+'</p>':''
      modal.innerHTML='<h2 id="ms-confirm-heading">'+L('Télécharger ce modèle ?','Download this model?','Dit model downloaden?')+'</h2>'+heading(m)+
        '<dl>'+row(disk,'≈ '+gib(m.size))+row(memory,'≈ '+gib(m.estimate))+row(L('Licence','License','Licentie'),e(m.license||L('À vérifier','Check required','Te controleren')))+
        row('Hugging Face',btn('source',e(m.repo)+external,'ms-link','data-idx="'+models.indexOf(m)+'"'))+
        row(L('Fichier','File','Bestand'),e(m.file))+'</dl>'+warning+
        '<p>'+L('Le fichier GGUF sera téléchargé depuis Hugging Face et conservé dans le dossier des modèles d’Oscar. Vérifie les conditions de la licence avant de continuer.','Oscar will download the GGUF file from Hugging Face and save it in the local models folder. Check the license terms before continuing.','Oscar downloadt het GGUF-bestand van Hugging Face en bewaart het in de lokale modellenmap. Controleer de licentievoorwaarden voor je doorgaat.')+'</p>'+
        '<p class="ms-error" role="alert" hidden></p><footer>'+btn('close',back,'','autofocus')+btn('confirm',icon('download',16)+L('Télécharger','Download','Downloaden')+' · '+gib(m.size),'primary')+'</footer>'
      modal.showModal()
    }
    function transfer(){
      const m=models.find(x=>x.id===progress.id)
      panel.hidden=!m||!['downloading','done','cancelled','error'].includes(progress.status)
      if(panel.hidden)return
      const {status}=progress
      if(panel.dataset.key!==m.id+':'+status){
        panel.dataset.key=m.id+':'+status
        panel.classList.toggle('ms-error',status==='error')
        const text={downloading,done:L('Téléchargement terminé','Download complete','Download voltooid'),cancelled:L('Téléchargement annulé','Download cancelled','Download geannuleerd'),error:L('Échec du téléchargement','Download failed','Download mislukt')}
        const controls=status==='downloading'?'<small></small>'+btn('cancel',back):
          (status==='done'?btn('manage',openEngine+icon('arrow',15)):'')+
          (status==='error'?btn('details',retry,'','data-idx="'+models.indexOf(m)+'"'):'')+
          btn('dismiss',icon('close',16),'quiet','aria-label="'+L('Fermer','Close','Sluiten')+'"')
        panel.innerHTML='<div><b class="ms-label" role="status">'+text[status]+' · '+e(m.name)+'</b>'+controls+'</div>'+
          (status==='downloading'?'<progress max="1" aria-label="'+downloading+'"></progress>':'')+
          (status==='error'?'<p>'+e(progress.error||'')+'</p>':'')
      }
      if(status==='downloading'){
        const received=safe(progress.received), total=safe(progress.total)
        const bar=panel.querySelector('progress')
        if(total)bar.value=clamp(received/total)
        else bar.removeAttribute('value')
        panel.querySelector('small').textContent=bytes(received)+(total?' / '+bytes(total)+' · '+Math.floor(100*clamp(received/total))+' %':'')
      }
    }
    function clearTimer(){clearTimeout(timer);epoch++}
    async function monitor(){
      clearTimer()
      const key=epoch
      if(!host.isConnected)return
      try{
        const prev=progress, next=await rpc('progress')
        if(!host.isConnected||key!==epoch)return
        progress=next
        if(next.status==='done'){
          models=models.map(m=>m.id===next.id?{...m,installed:true}:m)
        }
        transfer()
        if(prev.status!==next.status||prev.id!==next.id)renderList()
        if(next.status==='downloading')timer=setTimeout(monitor,600)
      }catch(err){
        if(!host.isConnected||key!==epoch)return
        panel.hidden=false
        panel.dataset.key=''
        panel.innerHTML='<div><b class="ms-label">'+L('Progression indisponible','Progress unavailable','Voortgang niet beschikbaar')+'</b>'+btn('check',retry)+'</div><p>'+alertText(err)+'</p>'
      }
    }
    async function load(){
      clearTimer()
      const key=epoch
      try{
        const list=await rpc('catalog')
        if(!host.isConnected||key!==epoch)return
        models=list
        filter.checked=models.some(m=>fit(m)==='good')
        $('.ms-controls').hidden=false
        renderHardware()
        renderList()
        await monitor()
      }catch(err){
        if(host.isConnected&&key===epoch) $('.ms-list').innerHTML=summary(L('Catalogue indisponible','Catalog unavailable','Catalogus niet beschikbaar'),alertText(err),btn('reload',retry))
      }
    }
    async function action(button){
      const name=button.dataset.store, m=models[button.dataset.idx]
      if(name==='manage')return change('engine')
      if(name==='scan'){
        button.disabled=true
        try {
          const [device,list]=await Promise.all([rpc('hardware'),rpc('catalog')])
          if(!host.isConnected)return
          hw=device
          models=list
          renderHardware()
          renderList()
        } finally {button.disabled=false}
        return
      }
      if(name==='close')return modal.close()
      if(name==='source')return rpc('modelLink',{id:m.id})
      if(name==='details')return confirmDownload(m)
      if(name==='reload')return load()
      if(name==='check')return monitor()
      if(name==='dismiss'){panel.hidden=true;return}
      if(name==='usage'||name==='clear'){
        if(name==='clear'){query.value='';filter.checked=false;sort.value='fit'}
        current=button.dataset.kind||'all'
        for(const tab of host.querySelectorAll('button[data-kind]')){
          const active=tab.dataset.kind===current
          tab.classList.toggle('active',active)
          tab.setAttribute('aria-pressed',String(active))
        }
        renderList()
        return
      }
      if(busy)return
      if(name==='confirm'||name==='cancel'){
        if(name==='confirm'&&(!chosen||!modal.open||progress.status==='downloading'))return
        busy=true
        clearTimer()
        const id=chosen?.id
        if(name==='confirm')modal.close()
        button.disabled=true
        renderList()
        try{
          if(name==='confirm'){
            progress={status:'downloading',id,received:0,total:0}
            transfer()
            await rpc('download',{id})
          }else await rpc('cancelDownload')
        }finally{
          busy=false
          if(host.isConnected){
            if(name==='confirm')chosen=null
            button.disabled=false
            await monitor()
            renderList()
          }
        }
      }
    }
    host.addEventListener('click',ev=>{
      const button=ev.target.closest('button[data-store]')
      if(!button||button.disabled)return
      action(button).catch(err=>{
        if(!host.isConnected)return
        if(modal.open){
          const field=modal.querySelector('.ms-error')
          field.hidden=false;field.textContent=err?.message||String(err)
        }else error(err)
      })
    })
    query.addEventListener('input',renderList)
    sort.addEventListener('change',renderList)
    filter.addEventListener('change',renderList)
    return load()
  }
})()
