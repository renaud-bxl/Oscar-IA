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
  function choose(active, push = false) {
    for (const tab of tabs) {
      const match = tab === active
      tab.setAttribute('aria-selected', String(match))
      tab.tabIndex = match ? 0 : -1
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !match
    }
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
  window.addEventListener('hashchange',()=>choose(current()))
  window.addEventListener('popstate',()=>choose(current()))
  choose(current())
  const canvas = document.getElementById('guide-art')
  function resize(){
    if (canvas.offsetWidth && canvas.offsetHeight && canvas.getContext('2d')) drawArt(canvas,'orb')
  }
  if (window.ResizeObserver) new ResizeObserver(resize).observe(canvas)
  else window.addEventListener('resize',resize)
  resize()
})()
