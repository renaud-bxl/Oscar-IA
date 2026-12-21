'use strict'
const {app, BrowserWindow, dialog, ipcMain, Menu, protocol, session, safeStorage} = require('electron')
const path = require('node:path')
const policy = require('./policy.cjs')
const {launch} = require('./transport.cjs')
const {createVault} = require('./vault.cjs')

let window, bridge, keys, quitting = false, picking = false

async function request(event, action, payload) {
  if (!policy.trusted(event, window) || quitting) return {error:'Accès refusé.'}
  try {
    policy.validate(action, payload)
    if (['keyStatus','keyStore','keyForget','key'].includes(action)) {
      return {value:await keys.request(action,payload)}
    }
    if (action === 'folder' || action === 'gguf') {
      if (picking) throw Error('Une sélection est déjà ouverte.')
      picking = true
      try {
        const options = action === 'folder'
          ? {title:'Choisir un dossier de projet', properties:['openDirectory']}
          : {title:'Choisir un modèle GGUF', properties:['openFile'], filters:[{name:'Modèle GGUF',extensions:['gguf']}]}
        const result = await dialog.showOpenDialog(window, options)
        return {value:result.canceled ? '' : result.filePaths[0] || ''}
      } finally { picking = false }
    }
    return {value:await bridge.call(action, payload)}
  } catch (e) { return {error:String(e.message || 'Erreur locale.').slice(0,800)} }
}

async function start() {
  const root = app.isPackaged ? path.join(process.resourcesPath, 'oscar') : path.resolve(__dirname, '..')
  Menu.setApplicationMenu(null)
  const isolated = session.fromPartition('oscar-ui', {cache:false})
  policy.secureSession(isolated, root)
  bridge = launch(root)
  keys = createVault({directory:app.getPath('userData'),storage:safeStorage,bridge})
  await keys.restore()
  if (quitting) return
  ipcMain.handle('oscar:request', request)
  window = new BrowserWindow({
    title:'Oscar IA · V2 Beta 10', width:1380, height:920, minWidth:860, minHeight:600,
    icon:path.join(__dirname, 'icons', '512x512.png'), backgroundColor:'#101018', show:false,
    webPreferences:{
      preload:path.join(__dirname, 'preload.cjs'), session:isolated, sandbox:true,
      contextIsolation:true, nodeIntegration:false, nodeIntegrationInWorker:false,
      nodeIntegrationInSubFrames:false, webviewTag:false, webSecurity:true,
      allowRunningInsecureContent:false, devTools:false, spellcheck:false, navigateOnDragDrop:false
    }
  })
  policy.secureContents(window.webContents)
  window.on('closed', () => { window = null })
  window.once('ready-to-show', () => window?.show())
  await window.loadURL(policy.entry)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.enableSandbox()
  protocol.registerSchemesAsPrivileged([{scheme:policy.scheme, privileges:{standard:true, secure:true}}])
  app.on('second-instance', () => {
    if (window?.isMinimized()) window.restore()
    window?.show()
    window?.focus()
  })
  app.on('window-all-closed', () => app.quit())
  app.on('before-quit', event => {
    if (!bridge) return
    event.preventDefault()
    if (quitting) return
    quitting = true
    Promise.resolve(keys?.settled()).then(() => bridge.close()).finally(() => { bridge = null; app.quit() })
  })
  app.whenReady().then(start).catch(() => {
    dialog.showErrorBox('Oscar IA', 'Impossible d’ouvrir l’interface locale. Vérifie les fichiers de l’application.')
    app.quit()
  })
}
