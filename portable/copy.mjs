// Copies only the files in the release inventory, into a new per-user folder.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'

const root = path.dirname(fileURLToPath(import.meta.url))
const dest = process.argv[2]
const inventory = JSON.parse(fs.readFileSync(path.join(root, 'files.json'), 'utf8'))
function stop(reason) { console.error(reason); process.exit(1) }
if (!path.isAbsolute(dest)) stop('Dossier invalide. Invalid destination.')
if (Number(process.versions.node.split('.')[0]) < 22) stop('Node.js 22+ · https://nodejs.org/')
const files = []
for (const [name, hash] of Object.entries(inventory)) {
  if (!/^(?:app\/(?:[A-Za-z0-9_-]+\.mjs|package\.json|public\/[A-Za-z0-9_-]+\.(?:html|css|js|svg))|icon\.ico|Start\.(?:cmd|sh)|ICONS-LICENSE\.txt|README\.txt)$/.test(name)) {
    stop('Chemin inattendu. Unexpected file path.')
  }
  const file = path.join(root, name)
  if (!fs.lstatSync(file).isFile()) stop('Fichier invalide. Invalid file.')
  const data = fs.readFileSync(file)
  if (createHash('sha256').update(data).digest('hex') !== hash) stop('Archive incomplète ou modifiée. Incomplete or modified archive.')
  files.push({name, data})
}
for (const name of ['bridge.mjs','public/index.html','package.json','portable-profile.mjs',
  'second-brain-personal.mjs','public/second-brain.js','public/second-brain.css']) {
  if (!inventory['app/'+name]) stop('Archive incomplète. Incomplete archive.')
}
// A pre-existing folder, file or link makes mkdir fail before writing anything.
fs.mkdirSync(path.dirname(dest), {recursive:true})
fs.mkdirSync(dest, {mode:0o700})
fs.mkdirSync(path.join(dest,'app'))
fs.mkdirSync(path.join(dest,'app','public'))
for (const {name, data} of files) {
  fs.writeFileSync(path.join(dest, name), data, {flag:'wx', mode:name === 'Start.sh' ? 0o700 : 0o600})
}
