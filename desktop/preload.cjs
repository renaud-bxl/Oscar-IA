'use strict'
const {contextBridge, ipcRenderer} = require('electron')
if (process.isMainFrame) {
  contextBridge.exposeInMainWorld('oscarDesktop', async (action, payload = {}) => {
    const result = await ipcRenderer.invoke('oscar:request', action, payload)
    if (result.error) throw Error(result.error)
    return result.value
  })
}
