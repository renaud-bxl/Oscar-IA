;(() => {
  'use strict'
  const tabs = [...document.querySelectorAll('[data-os]')]
  const current = () => {
    const hash = location.hash.slice(1).toLowerCase()
    const exact = tabs.find(item => item.dataset.os === hash)
    if (exact) return exact
    const platform = navigator.userAgentData?.platform || navigator.platform || ''
    const os = /^win/i.test(platform) ? 'windows' : /^linux/i.test(platform) && !/Android/i.test(navigator.userAgent) ? 'linux' : 'macos'
    return tabs.find(item => item.dataset.os === os)
  }
  function showChecksum() {
    const active = tabs.find(tab=>tab.getAttribute('aria-selected')==='true')
    if(!active)return
    const mac = document.getElementById('mac-panel')
    const commands = {
      macos:'shasum -a 256 Oscar-IA-macOS-arm64.'+(mac.dataset.format==='ZIP'?'zip':'dmg'),
      windows:'Get-FileHash .\\Oscar-IA-Windows-x64.exe -Algorithm SHA256',
      linux:'sha256sum Oscar-IA-Linux-x64.AppImage'
    }
    const label = active.dataset.os==='windows'?'PowerShell':'Terminal'
    const command = document.getElementById('checksum-command')
    const zip = document.getElementById('checksum-zip')
    zip.hidden = active.dataset.os!=='macos' || mac.dataset.format!=='DMG' || mac.dataset.zip!=='true'
    zip.textContent = zip.hidden ? '' : 'shasum -a 256 Oscar-IA-macOS-arm64.zip'
    command.textContent = active.dataset.os==='macos' && !mac.dataset.format ? '' : commands[active.dataset.os]
    command.previousElementSibling.textContent = command.textContent ? label : ''
  }
  document.addEventListener('oscar-builds',showChecksum)
  function choose(active, push = false) {
    for (const tab of tabs) {
      const match = tab === active
      tab.setAttribute('aria-selected', String(match))
      tab.tabIndex = match ? 0 : -1
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !match
    }
    showChecksum()
    const hash = '#' + active.dataset.os
    if (push && hash !== location.hash) {
      try {history.pushState(null,'',hash)} catch {location.hash=hash}
    }
  }
  tabs.forEach((tab,i) => {
    tab.addEventListener('click',()=>choose(tab,true))
    tab.addEventListener('keydown',event => {
      const dest = {ArrowRight:(i+1)%tabs.length,ArrowLeft:(i+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[event.key]
      if (!Number.isInteger(dest)) return
      event.preventDefault()
      choose(tabs[dest],true)
      tabs[dest].focus()
    })
  })
  const fromHistory=()=>{if(!location.hash || tabs.some(tab=>'#'+tab.dataset.os===location.hash)) choose(current())}
  window.addEventListener('hashchange',fromHistory)
  window.addEventListener('popstate',fromHistory)
  choose(current())
  const canvas = document.getElementById('guide-art')
  function resize(){
    if (canvas.offsetWidth && canvas.offsetHeight && canvas.getContext('2d')) drawArt(canvas,'orb')
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas)
  else window.addEventListener('resize',resize)
  resize()
})()
