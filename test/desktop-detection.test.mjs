import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { join, dirname } from 'node:path'
import { tmpdir } from 'node:os'
import { desktopInventory } from '../providers.mjs'

async function fixture(t, platform) {
  const home = await realpath(await mkdtemp(join(tmpdir(), 'oscar-desktops-')))
  t.after(() => rm(home, {recursive:true, force:true}))
  const options = {platform, home, env:{}, macRoot:join(home,'SystemApps'), linuxDirs:[join(home,'apps')]}
  const file = async (name, body = '') => {
    const path = join(home, name)
    await mkdir(dirname(path), {recursive:true})
    await writeFile(path, body)
  }
  return {file, scan:() => desktopInventory(options)}
}

test('macOS distingue les applications de chat, les clients de code et les homonymes de Vibe', async t => {
  const {file, scan} = await fixture(t, 'darwin')
  const bundle = (name, id) => file(name + '.app/Contents/Info.plist',
    '<plist><dict><key>CFBundleIdentifier</key>\n<string>' + id + '</string></dict></plist>')
  await bundle('SystemApps/Codex', 'com.openai.codex')
  await bundle('Applications/Claude Code', 'com.example.cli')
  await bundle('Applications/Antigravity', 'com.example.editor')
  await bundle('SystemApps/Vibe', 'com.example.transcription')
  const before = scan()
  for (const id of ['openai','claude','gemini','mistral']) {
    assert.deepEqual(before[id], {desktop:false, desktopName:''})
  }

  await bundle('SystemApps/ChatGPT', 'com.openai.codex')
  await bundle('Applications/Claude', 'com.anthropic.claudefordesktop')
  await bundle('Applications/Chrome Apps.localized/Google Gemini', 'com.google.Chrome.app.example')
  await bundle('SystemApps/Vibe', 'ai.mistral.lechat.desktop')
  await bundle('SystemApps/DeepSeek Harness', 'com.deepseek.dsh')
  const list = scan()
  for (const [id,desktopName] of Object.entries({
    openai:'ChatGPT', claude:'Claude', gemini:'Google Gemini', mistral:'Vibe', deepseek:'DeepSeek Harness'
  })) assert.deepEqual(list[id], {desktop:true, desktopName})
})

test('Windows détecte programmes, alias et raccourcis installés sans les lancer', async t => {
  const {file, scan} = await fixture(t, 'win32')
  await file('AppData/Local/AnthropicClaude/Claude.exe')
  await file('AppData/Local/Microsoft/WindowsApps/ChatGPT.exe')
  await file('AppData/Roaming/Microsoft/Windows/Start Menu/Programs/Edge Apps/Gemini.lnk')
  await file('AppData/Local/Programs/Le Chat/Le Chat.exe')
  const list = scan()
  assert.equal(list.openai.desktopName, 'ChatGPT')
  assert.equal(list.claude.desktopName, 'Claude')
  assert.equal(list.gemini.desktopName, 'Gemini')
  assert.equal(list.mistral.desktopName, 'Le Chat')
})

test('Linux reconnaît un lanceur local et une web app, ignore les entrées masquées et les commandes', async t => {
  const {file, scan} = await fixture(t, 'linux')
  await file('apps/chatgpt.desktop')
  await file('apps/le-chat.desktop')
  await file('apps/chrome-'+'a'.repeat(32)+'-Default.desktop', '[Desktop Entry]\nName=Gemini\nExec=ignored\n')
  await file('apps/msedge-'+'b'.repeat(32)+'-Default.desktop', '[Desktop Entry]\nName=Claude\nHidden=true\n')
  await file('apps/vibe.desktop')
  const list = scan()
  assert.equal(list.openai.desktopName, 'ChatGPT')
  assert.equal(list.gemini.desktopName, 'Gemini')
  assert.equal(list.mistral.desktopName, 'Le Chat')
  assert.equal(list.claude.desktop, false)
  assert.doesNotMatch(JSON.stringify(list), /oscar-desktops|ignored|Default.desktop/)
})
