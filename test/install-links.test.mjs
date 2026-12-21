import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createContext, runInContext } from 'node:vm'

const src = file => readFileSync(new URL('../docs/' + file, import.meta.url), 'utf8')
const context = createContext({ URL })
runInContext(src('site.js'), context)
const { collectBuilds, defaults } = context
const base = 'https://github.com/renaud-bxl/Oscar-IA/releases/download/'
const dmg = 'Oscar-IA-macOS-arm64.dmg', zip = 'Oscar-IA-macOS-arm64.zip'
const exe = 'Oscar-IA-Windows-x64.exe', sums = 'SHA256SUMS.txt'
function release(day, ...names) {
  const tag = 'v0.1.0-beta.' + day
  return {
    tag_name:tag, draft:false, published_at:'2026-12-0' + day + 'T09:00:00Z',
    assets:names.map(name => ({
      name, state:'uploaded', size:2345678, browser_download_url:base + tag + '/' + name
    }))
  }
}
const macNames = releases => Array.from(collectBuilds(releases).mac, file => file.name)

test('Only same-release macOS assets, DMG first and no stale or duplicate ZIP', () => {
  const old = release(7, zip, dmg)
  assert.deepEqual(macNames([old, release(8, dmg)]), [dmg])
  assert.deepEqual(macNames([old, release(8, exe)]), [dmg])
  assert.deepEqual(macNames([old, release(8, zip, zip, dmg)]), [dmg, zip])
  assert.deepEqual(macNames([old, release(8, zip)]), [zip])
  assert.deepEqual(macNames([release(8, 'Source code.zip', 'Oscar-IA.zip')]), [])
  assert.deepEqual(macNames([{...old, draft:true}, {...old, published_at:null}]), [])
  assert.deepEqual(Array.from(defaults().mac, file => file.name), [dmg])
})

test('Reject redirects, mismatched repositories, tags and filenames, incomplete assets and unrelated checksums', () => {
  const current = release(8, dmg, zip, sums)
  const [, archive, checksum] = current.assets
  const url = archive.browser_download_url
  for (const invalid of [
    url.replace('https:', 'http:'), url.replace('github.com', 'github.com.example.org'),
    url.replace('renaud-bxl', 'another-owner'), url.replace('beta.8', 'beta.7'),
    url.replace(zip, dmg), url + '?foo', url + '#bar', url.replace('github.com', 'user@github.com')
  ]) {
    archive.browser_download_url = invalid
    assert.deepEqual(macNames([current]), [dmg])
  }
  archive.browser_download_url = url
  for (const props of [{state:'new'}, {size:0}, {size:-1}, {size:'1'}]) {
    assert.deepEqual(macNames([{...current, assets:[{...archive, ...props}]}]), [])
  }
  checksum.browser_download_url = checksum.browser_download_url.replace('beta.8','beta.7')
  for (const file of collectBuilds([current]).mac) assert.equal(file.checksum, null)
})

// Exercise the actual page scripts with a small DOM and a stubbed release API.
async function guide(releases) {
  function element() {
    return {
      dataset:{}, children:[], previousElementSibling:{},
      append(...nodes) { this.children.push(...nodes) },
      replaceChildren() { this.children = [] },
      setAttribute(key, value) { this[key] = value },
      getAttribute(key) { return this[key] },
      addEventListener(name, fn) { this[name] = fn }
    }
  }
  const ids = {}, tabs = [], languages = []
  for (const id of ['guide-art','mac-zip-note','checksum-command','checksum-zip','retry','release-state']) ids[id] = element()
  for (const [system,os] of [['mac','macos'],['win','windows'],['linux','linux']]) {
    const card = ids[system + '-panel'] = element()
    card.files = element()
    card.querySelector = () => card.files
    const tab = element()
    tab.dataset.os = os
    tab.setAttribute('aria-controls',system + '-panel')
    tabs.push(tab)
  }
  for (const lang of ['fr','en']) {
    const button = element()
    button.dataset.lang = lang
    languages.push(button)
  }
  const document = {
    ...element(), documentElement:{}, createElement:element, createTextNode:text=>text,
    dispatchEvent(event) { this[event.type]?.() },
    getElementById:id=>ids[id],
    querySelectorAll:selector=>({'[data-os]':tabs,'[data-lang]':languages}[selector] || []),
    querySelector(selector) {
      if (selector === 'main[data-guide]') return {}
      const panel = /^\[data-system="(\w+)"\]$/.exec(selector)
      return panel ? ids[panel[1] + '-panel'] : ids[selector.slice(1)]
    }
  }
  const browser = createContext({
    document, window:element(), navigator:{language:'fr-BE'}, location:{hash:'#macos'},
    matchMedia:()=>({matches:true}), Event, URL, setTimeout, clearTimeout, AbortController,
    fetch:async()=>({ok:!!releases, json:async()=>releases})
  })
  for (const file of ['art.js','site.js','install.js']) runInContext(src(file), browser)
  await new Promise(resolve=>setImmediate(resolve))
  const links = () => ids['mac-panel'].files.children.flatMap(wrapper=>wrapper.children.filter(child=>child.href))
  return {ids, links, tabs, languages}
}

test('Both download buttons are localized and SHA-256 commands follow the chosen system', async () => {
  const release8 = release(8, zip, dmg, sums, exe)
  const {ids, links, tabs, languages} = await guide([release8])
  assert.deepEqual(links().map(a=>a.href), [dmg,zip,sums].map(name=>base + release8.tag_name + '/' + name))
  assert.equal(links()[1].children[0], 'ZIP direct via GitHub')
  assert.equal(ids['mac-zip-note'].hidden, true)
  assert.equal(ids['checksum-command'].textContent, 'shasum -a 256 ' + dmg)
  assert.equal(ids['checksum-zip'].textContent, 'shasum -a 256 ' + zip)
  languages[1].click()
  assert.equal(links()[1].children[0], 'Direct ZIP from GitHub')
  tabs[1].click()
  assert.equal(ids['checksum-zip'].hidden, true)
  assert.match(ids['checksum-command'].textContent, /Get-FileHash/)
  tabs[0].click()
  assert.equal(ids['checksum-zip'].hidden, false)
})

test('ZIP-only release renders a single link, one checksum command and no DMG instructions', async () => {
  const {ids,links} = await guide([release(8,zip)])
  assert.deepEqual(links().map(a=>a.title), [zip])
  assert.equal(ids['mac-panel'].dataset.format, 'ZIP')
  assert.equal(ids['checksum-command'].textContent, 'shasum -a 256 ' + zip)
  assert.equal(ids['checksum-zip'].hidden, true)
  assert.match(src('install.css'), /\[data-format=ZIP\] \.dmg-instructions/)
})

test('Offline or DMG-only releases never advertise a direct archive', async () => {
  for (const response of [null, [release(8,dmg)]]) {
    const {ids, links} = await guide(response)
    assert.equal(ids['mac-panel'].dataset.zip, 'false')
    assert.equal(ids['mac-zip-note'].hidden, false)
    assert.match(ids['mac-zip-note'].textContent, response ? /Aucun ZIP/ : /impossible/)
    assert.equal(ids['checksum-zip'].hidden, true)
    assert.equal(links().some(a=>a.href.endsWith('.zip')), false)
  }
  assert.doesNotMatch(src('install.html'), /href="[^"]+\.zip"/i)
})

test('V2 beta 10 · all installation buttons and checksums use the same release',()=>{
  const tag='v2.0.0-beta.10',linux='Oscar-IA-Linux-x64.AppImage'
  const next=release(9,dmg,zip,exe,linux,sums)
  next.tag_name=tag
  next.published_at='2026-12-21T05:00:00Z'
  for(const a of next.assets)a.browser_download_url=base+tag+'/'+a.name
  const files=collectBuilds([release(9,dmg,zip,exe,linux,sums),next])
  for(const [system,names] of Object.entries({mac:[dmg,zip],win:[exe],linux:[linux]})){
    assert.deepEqual(Array.from(files[system],a=>a.url),names.map(name=>base+tag+'/'+name))
    for(const a of files[system])assert.equal(a.checksum,base+tag+'/'+sums)
  }
})
