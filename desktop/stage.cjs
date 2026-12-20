'use strict'
const fs = require('node:fs/promises')
const path = require('node:path')
const {assets} = require('./policy.cjs')

async function stage(source, destination) {
  const ui = path.join(source, 'public')
  const index = await fs.readFile(path.join(ui, 'index.html'), 'utf8')
  const names = new Set(['index.html', ...Array.from(index.matchAll(/(?:src|href)="([^"]+)"/g), match => match[1])])
  for (const name of names) if (!assets.has(name)) throw Error('Ressource inconnue : ' + name)
  const files = (await fs.readdir(source, {withFileTypes:true}))
    .filter(entry => entry.isFile() && /^[a-zA-Z0-9_-]+\.mjs$/.test(entry.name))
    .map(entry => entry.name)
  if (!files.includes('bridge.mjs')) throw Error('Fichier bridge.mjs manquant.')
  const app = await fs.readFile(path.join(ui, 'app.js'), 'utf8')
  if (!app.includes('window.oscarDesktop')) throw Error('La page principale doit appeler la passerelle oscarDesktop.')
  // This is the dedicated, generated .bundle directory, never a project folder.
  await fs.rm(destination, {recursive:true, force:true})
  await fs.mkdir(path.join(destination, 'public'), {recursive:true})
  if(require("node:fs").existsSync(path.join(source,"ICONS-LICENSE.txt"))) await fs.copyFile(path.join(source,"ICONS-LICENSE.txt"),path.join(destination,"ICONS-LICENSE.txt"))
  for (const name of files) await fs.copyFile(path.join(source, name), path.join(destination, name))
  for (const name of assets.keys()) {
    const file = path.join(ui, name)
    const stat = await fs.lstat(file).catch(() => null)
    if (!stat && !names.has(name)) continue
    if (!stat?.isFile()) throw Error('Ressource absente ou invalide : ' + name)
    await fs.copyFile(file, path.join(destination, 'public', name))
  }
}

if (require.main === module) {
  stage(path.resolve(__dirname, '..'), path.join(__dirname, '.bundle')).catch(e => {
    console.error(e.message)
    process.exitCode = 1
  })
}
module.exports = {stage}
