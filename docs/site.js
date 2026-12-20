'use strict'

const repository = 'renaud-bxl/Oscar-IA'
const releaseAPI = 'https://api.github.com/repos/' + repository + '/releases?per_page=20'

// These are the stable native filenames published in v0.1.0-beta.3.
// The GitHub latest alias also works when the anonymous API quota is exhausted.
const publishedFiles = {
  'Oscar-IA-macOS-arm64.dmg':['mac','DMG','Apple silicon'],
  'Oscar-IA-macOS-arm64.zip':['mac','ZIP','Apple silicon'],
  'Oscar-IA-Windows-x64.exe':['win','EXE','x64'],
  'Oscar-IA-Linux-x64.AppImage':['linux','AppImage','x64']
}
const latestDownload = 'https://github.com/'+repository+'/releases/latest/download/'
function identifyAsset(asset) {
  const name = asset?.name
  if (!Object.hasOwn(publishedFiles,name) || !asset.size || asset.state !== 'uploaded') return
  const [platform,format,arch] = publishedFiles[name]
  try {
    const url = new URL(asset.browser_download_url)
    const prefix = '/' + repository.toLowerCase() + '/releases/download/'
    if (url.origin !== 'https://github.com' || url.username || url.password ||
        !url.pathname.toLowerCase().startsWith(prefix) || url.search || url.hash ||
        decodeURIComponent(url.pathname.split('/').pop()) !== name) return
    return {platform,name,arch,format,size:asset.size,url:url.href}
  } catch {return}
}
function defaults() {
  const result={mac:[],win:[],linux:[]}
  for(const [name,[platform,format,arch]] of Object.entries(publishedFiles)){
    if (format==='ZIP') continue
    result[platform]=[{name,platform,format,arch,url:latestDownload+name,checksum:latestDownload+'SHA256SUMS.txt'}]
  }
  return result
}
function collectBuilds(releases) {
  if (!Array.isArray(releases)) throw new Error('Invalid release list')
  const result = { mac:[], win:[], linux:[] }
  const available = releases.filter(r => r && !r.draft && r.published_at && Array.isArray(r.assets))
    .sort((a,b) => Date.parse(b.published_at) - Date.parse(a.published_at))
  for (const release of available) {
    const files = release.assets.map(identifyAsset).filter(Boolean)
      .sort((a,b) => Number(a.format==='ZIP') - Number(b.format==='ZIP'))
    for (const file of files) {
      if (result[file.platform].length) continue
      const sum = new URL('SHA256SUMS.txt',file.url).href
      const checksum = release.assets.some(a => a.name==='SHA256SUMS.txt' && a.state==='uploaded' &&
        a.browser_download_url===sum) ? sum : null
      result[file.platform].push({...file,tag:release.tag_name,preview:release.prerelease,checksum})
    }
  }
  return result
}

// A local illustration of note visibility and the app's two-step photo exercise.
// The examples only change the page. No notes, photos or window contents are read.
function setupDemos(find, all, t) {
  const memory = find('#memory-demo')
  const network = find('.network')
  const share = find('#sharing')
  const views = all('.views button')
  const pilot = find('#pilot-demo')
  const approve = find('#approve')
  const decline = find('#decline')
  let shared = true, step = 0, declined = false
  function showMemory() {
    memory.classList.toggle('private', !shared)
    find('#sharing-status').textContent = shared
      ? t('All three AIs will receive this note.', 'Les trois IA recevront cette note.')
      : t('Private note. Only you can see it here.', 'Note privée. Aucune IA ne la recevra.')
    share.textContent = shared ? t('Make private', 'Rendre privée') : t('Share note', 'Partager la note')
    for (const model of all('.models li')) {
      model.querySelector('.visibility').textContent = shared ? t('Shared','Partagée') : t('No access','Sans accès')
    }
  }
  for (const model of all('.models li')) {
    const tag = document.createElement('span')
    tag.className = 'visibility'
    model.append(tag)
  }
  for (const button of views) button.addEventListener('click', () => {
    network.dataset.view = button.dataset.view
    for (const view of views) view.setAttribute('aria-pressed',String(view === button))
  })
  share.addEventListener('click', () => {shared = !shared;showMemory()})
  function showPilot() {
    pilot.dataset.step = String(step)
    pilot.classList.toggle('declined', declined)
    find('.search span').textContent = step === 0
      ? t('Search by city','Rechercher une ville') : t('Brussels','Bruxelles')
    find('.count').textContent = ['6 photos','2 photos','1 photo'][step]
    find('#proposal').textContent = declined
      ? t('Declined. Nothing changed.', 'Action refusée. Rien n’a changé.')
      : [
        t('1/2 · Type “Brussels” in search.', '1/2 · Saisir « Bruxelles » dans la recherche.'),
        t('2/2 · Two photos. Turn on Favorites.', '2/2 · Deux photos. Activer les favoris.'),
        t('One favorite in Brussels. Palais de Justice.', 'Un favori à Bruxelles. Palais de Justice.')
      ][step]
    approve.textContent = declined ? t('Try again','Réessayer') : step === 2 ? t('Replay','Rejouer') : t('Approve','Autoriser')
    decline.hidden = declined || step === 2
  }
  decline.addEventListener('click', () => {
    declined = true
    showPilot()
    approve.focus({preventScroll:true})
  })
  approve.addEventListener('click', () => {
    if (declined) declined = false
    else step = (step + 1) % 3
    showPilot()
  })
  for (const element of all('.views, .demo-action')) element.hidden = false
  return () => {showMemory();showPilot()}
}

function bootPage() {
  const find = selector => document.querySelector(selector)
  const all = selector => [...document.querySelectorAll(selector)]
  const original = all('[data-fr]').map(element => [element,element.textContent])
  const retry = find('#retry')
  const releaseState = find('#release-state')
  const media = matchMedia('(prefers-reduced-motion: reduce)')
  const pause = find('.motion')
  const guide = Boolean(find('main[data-guide]'))
  let running = !media.matches
  let locale = (navigator.languages || [navigator.language]).find(code => /^(fr|en)\b/i.test(code))?.slice(0,2).toLowerCase() || 'en'
  try {
    const saved = localStorage.getItem('oscar-page-locale')
    if (saved==='fr' || saved==='en') locale = saved
  } catch { /* Browser storage is optional. */ }
  const t = (en,fr) => locale==='fr' ? fr : en
  const showDemos = find('#memory-demo') ? setupDemos(find, all, t) : null
  let status = 'pending', results = defaults()
  const label = () => {
    if (!pause) return
    const text = running ? t('Pause animation','Mettre l’animation en pause') : t('Play animation','Relancer l’animation')
    pause.setAttribute('aria-label',text)
    pause.title = text
    pause.setAttribute('aria-pressed',String(!running))
  }
  function showFiles() {
    let count = 0
    for (const system of ['mac','win','linux']) {
      const card = find('[data-system="'+system+'"]')
      const section = card.querySelector('.files')
      const files = results?.[system] || []
      card.dataset.format = files[0]?.format || ''
      section.replaceChildren()
      if (!files.length) {
        const placeholder = document.createElement('span')
        placeholder.className = 'unavailable'
        placeholder.textContent = status==='pending' ? t('Checking…','Vérification…') :
          status==='failed' ? t('Availability unknown','Disponibilité inconnue') : t('No build published yet','Aucune version publiée')
        section.append(placeholder)
      }
      for (const file of files) {
        count++
        const wrapper = document.createElement('div')
        const anchor = document.createElement('a')
        anchor.href = file.url
        anchor.className = 'file'
        anchor.title = file.name
        anchor.setAttribute('aria-label',t('Download ','Télécharger ')+file.name)
        anchor.innerHTML = icon('download',18)
        const format = file.format
        anchor.append(document.createTextNode(t('Download ','Télécharger ')+format+(file.arch?' · '+file.arch:'')))
        const meta = document.createElement('p')
        meta.className='meta'
        const size = (file.size/1e6).toLocaleString(locale,{maximumFractionDigits:1})
        const weight = file.size < 1000000 ? Math.ceil(file.size/1000).toLocaleString(locale)+t(' KB',' ko') : size+t(' MB',' Mo')
        meta.textContent = file.size ? [file.tag,file.preview?t('Preview','Bêta'):null,weight].filter(Boolean).join(' · ') : t('Latest desktop release','Dernière version de bureau')
        if (guide) {
          const filename = document.createElement('span')
          filename.className = 'filename'
          filename.textContent = file.name
          meta.append(filename)
        }
        wrapper.append(anchor,meta)
        if (guide && file.checksum) {
          const checksum = document.createElement('a')
          checksum.href = file.checksum
          checksum.className = 'checksum'
          checksum.textContent = 'SHA256SUMS.txt'
          wrapper.append(checksum)
        }
        section.append(wrapper)
      }
    }
    if(guide) document.dispatchEvent(new Event('oscar-builds'))
    retry.hidden = status==='pending' || (status==='ok' && count===3)
    releaseState.textContent = status==='pending'
      ? t('Checking releases on GitHub…','Vérification des versions sur GitHub…')
      : status==='failed'
      ? t('Version details unavailable. The buttons link to the latest desktop release on GitHub.','Détails de version indisponibles. Les boutons pointent vers la dernière version de bureau sur GitHub.')
      : !count
      ? t('No installers found in recent public releases.','Aucun installateur dans les dernières versions publiques.')
      : t('Latest available build per system, from GitHub Releases. Check the release notes before installing.',
          'Dernière version disponible par système sur GitHub. Consulte les notes de version avant l’installation.')
  }
  async function check() {
    status='pending'
    results=defaults()
    showFiles()
    const cancellation = new AbortController()
    const timer = setTimeout(()=>cancellation.abort(),9000)
    try {
      const response = await fetch(releaseAPI, {signal:cancellation.signal,credentials:'omit',
        headers:{Accept:'application/vnd.github+json'},referrerPolicy:'no-referrer'})
      if (!response.ok) throw Error('HTTP '+response.status)
      results = collectBuilds(await response.json())
      status='ok'
    } catch {status='failed'}
    finally {clearTimeout(timer);showFiles()}
  }
  function translate(){
    document.documentElement.lang = locale
    document.title = guide ? t('Oscar IA · Installation guide','Oscar IA · Guide d’installation') :
      t('Oscar IA · Shared brain and Copilot','Oscar IA · Cerveau partagé et mode Pilote')
    for (const [el,english] of original) el.textContent = t(english,el.dataset.fr)
    for (const el of all('[data-lang]')) el.setAttribute('aria-pressed',String(el.dataset.lang===locale))
    showDemos?.()
    label()
    showFiles()
  }
  all('[data-lang]').forEach(button => button.addEventListener('click',()=>{
    locale=button.dataset.lang
    try { localStorage.setItem('oscar-page-locale',locale) } catch { /* no persistent storage */ }
    translate()
  }))
  retry.addEventListener('click',check)
  for (const el of all('[data-icon]')) el.insertAdjacentHTML('beforeend',icon(el.dataset.icon,23))
  translate()
  check()
  if (guide) return

  // The hero artwork is a static plot that survives canvas eviction and page restoration.
  const scene = find('.visual')
  const mesh = find('#mesh')
  const layer = find('#particles')
  const context = layer.getContext('2d')
  if (!context) return
  let width, height, raf, visible = true, elapsed = 0, last = 0
  function frame() {
    const c = context, tau = Math.PI*2
    c.clearRect(0,0,width,height)
    c.save()
    c.translate(width*.57,height*.5)
    c.scale(height/300,height/300)
    c.rotate(-.30)
    c.globalCompositeOperation = 'lighter'
    for (let i=0;i<48;i++) {
      const a=i*2.39996+elapsed*(.085+.023*(i%5)), b=i*1.35, t=b+2*a
      const radius=96+35*Math.cos(t)+10*Math.sin(3*a+b)
      const x=radius*Math.cos(a)*1.22+12*Math.cos(3*a+b)
      const y=radius*Math.sin(a)*.66+33*Math.sin(t)+17*Math.cos(2*a)
      const s=.45+(i%5)*.22
      c.globalAlpha=.55+.35*Math.sin(elapsed*1.25+i)
      c.fillStyle=i%2?'#e1edff':'#eec8ff'
      c.shadowColor='#9b80ff'
      c.shadowBlur=6
      c.beginPath()
      c.arc(x,y,s,0,tau)
      c.fill()
    }
    c.restore()
  }
  function resize(){
    width = mesh.offsetWidth
    height = mesh.offsetHeight
    if (!width || !height) return
    const ratio = Math.min(window.devicePixelRatio || 1, 2)
    layer.width = Math.round(width * ratio)
    layer.height = Math.round(height * ratio)
    context.setTransform(layer.width/width,0,0,layer.height/height,0,0)
    frame()
  }
  function step(now) {
    if (now-last >= 32) {
      elapsed += Math.min(60,now-last)/1000
      last=now
      frame()
    }
    raf=requestAnimationFrame(step)
  }
  function update(){
    cancelAnimationFrame(raf)
    label()
    const animate=running && visible && !document.hidden
    scene.classList.toggle('moving',animate)
    if (animate) raf=requestAnimationFrame(step)
  }
  pause.hidden=false
  pause.addEventListener('click',()=>{running=!running;update()})
  media.addEventListener?.('change',event=>{running=!event.matches;update()})
  document.addEventListener('visibilitychange',update)
  window.addEventListener('pageshow',()=>{resize();update()})
  if (window.IntersectionObserver) new IntersectionObserver(([entry])=>{
    visible=entry.isIntersecting;update()
  }).observe(scene)
  if (window.ResizeObserver) new ResizeObserver(resize).observe(scene)
  else window.addEventListener('resize',resize)
  resize()
  update()
}
if (typeof document !== 'undefined') bootPage()
if (typeof window !== 'undefined' && typeof window.brandIcon === 'function') {
  document.querySelectorAll('[data-brand]').forEach(item => {
    item.insertAdjacentHTML('afterbegin', window.brandIcon(item.dataset.brand))
    item.querySelector('svg')?.setAttribute('aria-hidden','true')
  })
}
