;(() => {
  'use strict'
  const exercise = 'Cherche les photos de Bruxelles puis active le filtre Favoris.'
  const photos = [
    ['Bruxelles', 'Palais de Justice', true], ['Gand', 'Le canal', false],
    ['Bruxelles', 'Cinquantenaire', false], ['Gand', 'Les quais', true],
    ['Ostende', 'Plage au crépuscule', true], ['Ostende', 'Les dunes', false]
  ]
  const normalized = value => String(value).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  const restricted = text => /\b(envoy\w*|envoi\w*|send|soumettre|submit|publier|publish|poster|valider le paiement|payer|acheter|order now|purchase|checkout|transferer|virement|supprim\w*|effac\w*|corbeille|delete|remove|discard|trash|erase|desinstall\w*|mot de passe|password|passcode|identifiant\w*|sign in|log ?in|authentifi\w*|carte bancaire|cle api|api key|credit card|cvv|code de securite|otp|sudo|shell|terminal|powershell|cmd\.exe|console|execut\w*|install\w*|autoriser|allow|permission\w*)\b|(?:javascript|file|data):|(?:^|\s)(?:sk-|ghp_)[a-z0-9_-]{12,}/.test(normalized(text))
  const blockedApp = name => /\b(terminal|iterm\d*|ghostty|warp|kitty|alacritty|powershell|script editor|editeur de scripts|automator|passwords|1password|bitwarden|trousseaux|mots de passe|messages|mail|outlook|whatsapp|signal|telegram)\b/.test(normalized(name))
  const symbols = {
    eye:'<path d="M2 12Q12 -3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    mic:'<rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 10v2a7 7 0 0 0 14 0v-2m-7 9v3"/>',
    click:'<path d="M4 3l16 8-7 2-3 7zM14 14l6 6"/>',
    type:'<path d="M4 7V4h16v3M12 4v16m-4 0h8"/>',
    scroll:'<path d="M12 2v20M7 7l5-5 5 5M7 17l5 5 5-5"/>',
    done:'<path d="M3 12l6 6L21 6"/>',
    spark:'<path d="M10 4q0 9-8 9 8 0 8 9 0-9 8-9-8 0-8-9zm9-3v6m-3-3h6"/>',
    search:'<circle cx="10" cy="10" r="6"/><path d="M14 14l6 6"/>',
    window:'<rect x="2" y="4" width="20" height="16" rx="3"/><path d="M2 9h20"/>'
  }
  const glyph = name => '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+symbols[name]+'</svg>'
  const labels = {click:'Cliquer',type:'Saisir',scroll:'Faire défiler',done:'Objectif atteint'}
  function simulate(goal, album) {
    const city = ({brussels:'Bruxelles',brussel:'Bruxelles',ghent:'Gand',gent:'Gand',ostend:'Ostende',oostende:'Ostende'})[normalized(goal).match(/brussels?|ghent|gent|oostende|ostend/)?.[0]] || photos.find(([name]) => normalized(goal).includes(normalized(name)))?.[0]
    const favorites = /favori|favouri|etoile|star|sterretje/.test(normalized(goal))
    if (!city && !favorites) throw Error('Dans cet exercice, demande Bruxelles, Ostende, Gand ou les favoris.')
    if (album.query !== (city || '')) return { kind:'type', index:1, text:city || '',
      reason:city ? 'Filtrer les photos sur la ville demandée.' : 'Revenir à toutes les villes.' }
    if (album.favorites !== favorites) return {kind:'click', index:2, text:'', reason:favorites
      ? 'Afficher uniquement les photos marquées d’une étoile.' : 'Afficher aussi les photos sans étoile.'}
    return {kind:'done', reason:'Les filtres demandés sont actifs dans la photothèque de démonstration.'}
  }
  function lineAt(snapshot, index) {
    return snapshot.split('\n').find(row => Number(row.match(/^\s*(?:\[|#)?(\d+)(?:\]|\s|:|\.|\)|\|)/)?.[1]) === index)
  }
  function safeSnapshot(raw) {
    if (typeof raw !== 'string' || !raw.trim()) throw Error('Aucun élément accessible. Vérifie la fenêtre et les autorisations.')
    // Une ligne écartée ne peut plus être proposée par le modèle.
    const rows = raw.split('\n').filter(row =>
      !/password|mot de passe|securetextfield|api[_ -]?key|[a-z0-9_-]{24,}\.[a-z0-9_-]{20,}|\b(?:sk-|ghp_)[a-z0-9_-]{12,}|\b(?:\d[ -]?){15,19}\b/i.test(row))
    const result = rows.join('\n')
    const visible = result.length <= 16000 ? result : result.slice(0,16000).replace(/\n[^\n]*$/, '')
    if (!visible.trim()) throw Error('Aucun élément utilisable pour cette fenêtre.')
    return visible
  }
  function verify(action, snapshot) {
    if (!action || !Object.hasOwn(labels,action.kind)) throw Error('Proposition non reconnue. Observe de nouveau la fenêtre.')
    if (action.kind === 'done') return
    const row = Number.isSafeInteger(action.index) && lineAt(snapshot, action.index)
    if (!row || restricted(row) || restricted(action.text || '')) throw Error('Action ou élément non autorisé.')
    if (action.kind === 'scroll' && !['up','down'].includes(action.text)) throw Error('Direction de défilement inconnue.')
    if (action.kind === 'type' && (typeof action.text !== 'string' || action.text.length > 1000 ||
      /[\u0000-\u001f\u007f\u2028-\u202e\u2066-\u2069]|https?:\/\/|(?:^|\s)(?:curl|wget|bash|zsh|osascript)\s|\$\(/i.test(action.text))) throw Error('Saisie non autorisée. Utilise du texte simple.')
  }
  window.pilotPage = function pilotPage({ container, ai, rpc, e, message, team = [] }) {
    const native = typeof window.oscarNative === 'function'
    const Voice = window.SpeechRecognition || window.webkitSpeechRecognition
    const root = document.createElement('div')
    root.className = 'pi-page'
    container.replaceChildren(root)
    const agents = ai.filter(a=>!['muse','genspark'].includes(a.id)).flatMap(a => a.modes.filter(m => m.ready && m.id !== 'relay').flatMap(m => {
      const current = team.find(x => x.id === a.id && x.mode === m.id)?.model
      const models = [...new Set([current, m.defaultModel, ...m.models])].filter(model =>
        model && (m.id !== 'local' || m.models.includes(model)))
      return models.map(model => ({
        id:a.id, name:a.name, mode:m.id, model, label:a.name+' · '+m.name+' · '+model,
        rank: (m.id === 'local' ? 0 : 2) + (current === model ? 0 : 1)
      }))
    })).sort((a,b) => a.rank-b.rank)
    let demo = !native, apps = [], target = '', which = 0, goal = demo ? tr(exercise) : ''
    let busy = '', snapshot = '', plan = null, warning = '', record = null, count = 0, observed = ''
    let album = { query:'', favorites:false }, recordedGoal = ''
    const here = () => root.isConnected
    const button = (action, text, disabled = false, cls = '') => '<button type="button" class="'+cls+'" data-pilot="'+action+'"'+(disabled?' disabled':'')+'>'+text+'</button>'
    const option = (value, label, active) => '<option value="'+e(value)+'"'+(active?' selected':'')+'>'+e(label)+'</option>'
    const app = () => apps.find(a => a.id === target)
    const model = () => agents[which]
    const invalidate = () => {plan = null; warning = ''}
    const clear = () => { invalidate(); snapshot = ''; observed = '' }
    function albumView() {
      const filtered = photos.filter(([city, ,fav]) => (!album.query || city === album.query) && (!album.favorites || fav))
      return '<div class="pi-album" aria-label="Photothèque simulée"><div class="pi-bar"><i></i><i></i><i></i><b>Photothèque</b></div>'+
        '<div class="pi-controls"><div class="'+(plan?.index===1?'pi-ring':'')+'">'+glyph('search')+e(album.query||'Rechercher une ville')+'</div>'+
        '<div class="'+(album.favorites?'pi-on ':'')+(plan?.index===2?'pi-ring':'')+'">★ Favoris</div></div>'+
        '<div class="pi-photos">'+filtered.map(p => '<div><div class="pi-art pi-art-'+photos.indexOf(p)+'">'+(p[2]?'<b>★</b>':'')+'</div><strong>'+e(p[1])+'</strong><span>'+e(p[0])+'</span></div>').join('')+
        '</div><div class="pi-caption">'+filtered.length+' photo'+(filtered.length>1?'s':'')+'</div></div>'
    }
    function snapshotView() {
      if (!snapshot) return '<div class="pi-empty">'+glyph('window')+'<b>En attente d’observation</b><span>Choisis une fenêtre et clique sur « Observer » pour lire ses éléments accessibles.</span></div>'
      return '<pre class="pi-tree" tabindex="0" aria-label="Texte exact partagé avec le modèle">'+snapshot.split('\n').map(line =>
        plan && plan.kind !== 'done' && line===lineAt(snapshot,plan.index)?'<mark>'+e(line)+'</mark>':e(line)).join('\n')+'</pre>'
    }
    function proposal() {
      if (!plan) return ''
      const done = plan.kind === 'done'
      const value = plan.kind==='scroll' ? (plan.text==='up'?'Vers le haut':'Vers le bas') :
        plan.kind==='type' ? (plan.text || 'Vider le champ') : ''
      const detail = done ? '' : '<div class="pi-point">'+e(lineAt(snapshot,plan.index))+'</div>'+
        (value ? '<div class="pi-content">'+e(value)+'</div>' : '')
      return '<section class="pi-proposal '+(done?'pi-finished':'')+'"><strong>'+glyph(plan.kind)+
        (done && !demo?'Fin de l’analyse':labels[plan.kind])+'</strong>'+detail+
        '<p>'+e(plan.reason)+'</p>'+(done
        ? button('reset',demo?'Recommencer l’exercice':'Nouvel objectif')
        : '<div class="pi-actions">'+button('apply',glyph('done')+(demo?'Appliquer dans la démo':'Autoriser cette action'),false,'pi-primary')+
        button('refuse','Refuser')+'</div>')+'</section>'
    }
    function render() {
      if (!here()) return
      const agent = model(), selected = app()
      const modeNav = '<div class="pi-modes" role="group" aria-label="Mode du pilote">'+button('demo','Exercice',false,demo?'pi-current':'')+
        (native ? button('native','Mon Mac',false,demo?'':'pi-current'):'')+'</div>'
      const aim = '<div class="pi-goal"><div class="pi-title"><label for="pi-goal">Objectif</label>'+
        (Voice && !demo ? button('dictate',glyph('mic')+(record?'Arrêter':'Dicter'),false,'pi-dictate') : '')+'</div>'+
        '<textarea id="pi-goal" data-field="goal" maxlength="1600" rows="3" placeholder="Par exemple, cherche les photos de Bruxelles.">'+e(goal)+'</textarea>'+
        (demo?'<span>Essaie Bruxelles, Gand ou Ostende, avec ou sans favoris.</span>':Voice?'<span>La dictée peut utiliser le service vocal du navigateur.</span>':'')+'</div>'
      const setup = demo ? '' : '<div class="pi-target"><label for="pi-target">Application ouverte</label><div class="pi-group">'+
        '<select id="pi-target" data-field="target">'+option('',apps.length?'Choisis une fenêtre':'Liste à charger',!target)+apps.map(x=>option(x.id,x.name,x.id===target)).join('')+'</select>'+
        button('list',apps.length?'Actualiser':'Lister')+'</div></div>'+
        '<label for="pi-model">IA et modèle</label><select id="pi-model" data-field="model">'+(agents.length
        ? agents.map((a,i)=>option(i,a.label,i===which)).join('') : option('','Aucun modèle disponible',true))+'</select>'+
        (!agent?'<span>Ajoute un modèle dans Connexions IA ou active Oscar Local.</span>':'')
      const canAsk = snapshot && (demo || agent) && !record
      const askLabel = demo?'Proposer une action':(agent?.mode === 'local'?'Consulter ':'Envoyer à ')+e(agent?.name||'une IA')
      const footer = demo ? 'Exercice guidé hors ligne. Aucune donnée envoyée, aucune application pilotée.' :
        !snapshot?'L’accès aux éléments de la fenêtre peut nécessiter l’autorisation Accessibilité de macOS.' :
          !agent ? 'L’observation reste sur cet ordinateur.' :
          'Vérifie l’aperçu. Seuls ton objectif et le texte affiché seront transmis '+(agent.mode==='local'?'au modèle local.':'au fournisseur distant. Des frais peuvent s’appliquer.')
      root.innerHTML = '<div class="pi-head"><div><h1>Pilote</h1><p>Observe une fenêtre, examine la proposition et décide de chaque action.</p></div>'+modeNav+'</div>'+
        (!native ? '<div class="pi-browser">Le contrôle des fenêtres est disponible dans l’application macOS. Entraîne-toi ici sur une photothèque fictive.</div>':'')+
        '<div class="pi-layout"><div class="pi-card pi-panel">'+setup+aim+
        '<div class="pi-actions">'+button('observe',glyph('eye')+(snapshot?'Réobserver':'Observer'),(!demo&&!target)||!!record,snapshot?'':'pi-primary')+
        (!plan&&snapshot ? button('plan',glyph('spark')+askLabel,!canAsk||!goal.trim(),'pi-primary'):'')+'</div>'+
        '<div class="pi-feedback" role="status">'+(busy?'<div class="pi-working">'+e(busy)+'</div>':warning?'<div class="pi-warning">'+e(warning)+'</div>':'')+
        (!busy?proposal():'')+'</div><span class="pi-tip">'+e(footer)+'</span></div>'+
        '<section class="pi-card pi-preview"><div class="pi-title"><h2>'+e(demo?'Photothèque simulée':selected?.name||'Aperçu de la fenêtre')+'</h2>'+
        (observed?'<span>'+e(observed)+'</span>':'')+'</div>'+(demo?albumView():snapshotView())+
        '<div class="pi-bottom"><span>'+e(snapshot?(count?count+' action'+(count===1?' approuvée':'s approuvées'):'Aucune action effectuée'):demo?'Pour commencer, clique sur « Observer ».':'Aucune observation')+'</span>'+
        (demo ? (plan?.kind==='done'?'':button('reset','Réinitialiser')) : snapshot?button('forget','Effacer l’aperçu'):'')+'</div>'+
        (demo&&snapshot?'<pre class="pi-sample">'+e(snapshot)+'</pre>':'')+'</section></div>'
      if (busy || record) root.querySelectorAll('button,textarea,select').forEach(el => {el.disabled = !!busy || el.dataset.pilot!=='dictate'})
      root.setAttribute('aria-busy',String(Boolean(busy)))
    }
    function reset() {
      album = { query:'', favorites:false }; count = 0
      goal = demo ? tr(exercise) : ''
      clear()
    }
    function checkTarget() {
      if (!app() || blockedApp(app().name)) throw Error('Sélectionne une application compatible.')
    }
    async function observe() {
      clear()
      if (demo) {
        snapshot = '[1] Recherche · '+(album.query||'champ vide')+'\n[2] Favoris · '+(album.favorites?'activé':'désactivé')
      } else {
        checkTarget()
        const result = await rpc('observe',{target})
        if (!here()) return
        snapshot = safeSnapshot(result?.text)
      }
      observed = new Date().toLocaleTimeString('fr-BE',{hour:'2-digit',minute:'2-digit',second:'2-digit'})
    }
    async function propose() {
      if (!snapshot || !goal.trim() || goal.length > 1600) throw Error('Indique ton objectif et observe la fenêtre.')
      if (demo) {
        plan = simulate(goal, album)
        return
      }
      checkTarget()
      if (restricted(goal)) throw Error('Cet objectif est exclu du pilote. Choisis une opération de navigation ou de recherche.')
      if (!model()) throw Error('Connecte d’abord un modèle.')
      const {id,mode,model:identifier} = model()
      const answer = await rpc('pilotPlan', {agent:{id,mode,model:identifier},goal,snapshot})
      verify(answer,snapshot)
      if (here()) plan = answer
    }
    async function apply() {
      if (!plan || plan.kind === 'done' || !snapshot) return
      const approved = plan
      if (demo) {
        if (approved.index === 1) album.query = approved.text
        else if (approved.index === 2) album.favorites = !album.favorites
      } else {
        checkTarget()
        verify(approved,snapshot)
        const fresh = await rpc('observe',{target})
        if (!here()) return
        if (safeSnapshot(fresh?.text)!==snapshot) {
          throw Error('Le contenu de la fenêtre a changé. Observe-la à nouveau avant toute action.')
        }
        clear()
        await rpc('perform',{target,index:approved.index,kind:approved.kind,text:approved.text||''})
        if (!here()) return
      }
      count++
      await observe()
      if (demo && simulate(goal,album).kind==='done') plan = simulate(goal,album)
      if (here()) message(demo?'Action simulée.':'Action effectuée. Vérifie le nouvel aperçu.')
    }
    function dictate() {
      if (record) { record.stop(); return }
      if (!Voice || demo) return
      if (!window.confirm('Le navigateur peut transmettre ta voix au service de reconnaissance vocale. Commencer la dictée de l’objectif ?')) return
      invalidate()
      const voice = new Voice()
      record = voice
      voice.lang = locale()
      voice.interimResults = false
      voice.continuous = false
      recordedGoal = goal
      voice.onresult = ({results}) => {
        if (record !== voice || !here()) return
        goal = (recordedGoal+' '+results[0][0].transcript).trim().slice(0,1600)
      }
      voice.onerror = () => { if (here()) warning='Dictée indisponible. Saisis ton objectif au clavier.' }
      voice.onend = () => { if(record===voice){record=null;render()} }
      try { voice.start() } catch { record=null; warning='Dictée indisponible. Saisis ton objectif au clavier.' }
      render()
    }
    if (Voice) {
      const observer = new MutationObserver(() => {
        if (!here()) {
          observer.disconnect()
          if (record) {record.abort();record = null}
        }
      })
      observer.observe(container,{childList:true})
    }
    root.addEventListener('input', ({target:input}) => {
      if (input.dataset.field !== 'goal' || busy || record) return
      goal = input.value
      if (plan || warning) {
        const {selectionStart,selectionEnd} = input
        invalidate(); render()
        const replacement = root.querySelector('[data-field="goal"]')
        replacement.focus()
        replacement.setSelectionRange(selectionStart,selectionEnd)
      }
      const ask = root.querySelector('[data-pilot="plan"]')
      if (ask) ask.disabled = !(goal.trim() && (demo || model()))
    })
    root.addEventListener('change', ({target:input}) => {
      if (busy || record) return
      if (input.dataset.field === 'target') {
        target = input.value; count = 0; clear(); render()
      }
      if (input.dataset.field === 'model') {
        which = Number(input.value); invalidate(); render()
      }
    })
    root.addEventListener('click', async event => {
      const button = event.target.closest('button[data-pilot]')
      if (!button || button.disabled || !root.contains(button) || !here() || busy) return
      const action = button.dataset.pilot
      if (action === 'dictate') {dictate();return}
      if (record) return
      warning = ''
      if (action === 'demo' || action === 'native') {
        if (demo !== (action==='demo') && (native || action==='demo')) {
          demo = action==='demo'; target = ''; reset()
        }
        render(); return
      }
      if (action === 'reset') {reset();render();return}
      if (action === 'forget') {clear();render();return}
      if (action === 'refuse') {invalidate(); render(); message('Proposition refusée. Aucune action effectuée.');return}
      busy = ({list:'Recherche des applications…',observe:'Lecture des éléments accessibles…',
        plan:'Préparation d’une proposition…',apply:'Action en cours…'})[action]
      if (!busy) return
      render()
      try {
        if (action === 'list' && native && !demo) {
          target = ''; apps = []; clear(); count=0
          const list = await rpc('windows')
          apps = list.filter(a => a && typeof a.id==='string' && a.id && typeof a.name==='string' && !blockedApp(a.name))
          if (!apps.length) warning='Aucune application compatible. Ouvre une fenêtre puis actualise la liste.'
        } else if (action === 'observe') await observe()
        else if (action === 'plan') await propose()
        else if (action === 'apply') await apply()
      } catch (issue) {
        if (here()) {
          if (action === 'apply') clear()
          warning = issue?.message || String(issue)
        }
      } finally {busy = '';render()}
    })
    render()
  }
})()
