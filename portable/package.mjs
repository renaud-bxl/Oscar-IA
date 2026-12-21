// Run on a release machine with Node.js >= 22 and Info-ZIP zip/unzip.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.dirname(here)
const {version} = JSON.parse(read(path.join(root,'package.json')).toString())
if (!/^\d+\.\d+\.\d+(?:-beta\.\d+)?$/.test(version)) throw Error('Invalid portable version')
const output = path.resolve(process.argv[2] || 'outputs')
const releases = [
  {platform:'Windows', folder:'windows', extra:['Install.cmd','Install.ps1','Start.cmd','README.txt']},
  {platform:'Linux', folder:'linux', extra:['install.sh','Start.sh','README.txt']}
]
const modules = new Set(['bridge.mjs'])
function read(file) {
  if (!fs.lstatSync(file).isFile()) throw Error('Not a regular file: ' + path.basename(file))
  const content = fs.readFileSync(file)
  if (/(?:\/Users\/|\/home\/|[A-Za-z]:\\+Users\\+)[^\s/\\]+[/\\]/i.test(content.toString())) {
    throw Error('Absolute user path in: ' + path.basename(file))
  }
  return content
}
// Include only runtime modules reachable from the bridge, including lazy imports.
for (const name of modules) {
  const code = read(path.join(root, name)).toString()
  for (const match of code.matchAll(/(?:from\s*|import\s*\(\s*|import\s*)['"]\.\/([A-Za-z0-9_-]+\.mjs)['"]/g)) modules.add(match[1])
}
const index = read(path.join(root, 'public','index.html')).toString()
const assets = new Set(['index.html'])
for (const match of index.matchAll(/(?:src|href)="([^"]+)"/g)) {
  if (!/^[\w-]+\.(?:js|css|svg)$/.test(match[1])) throw Error('Unsupported asset: ' + match[1])
  assets.add(match[1])
}
const app = [...modules, ...Array.from(assets, name => 'public/' + name)]
for (const name of ['bridge','core','engine','providers','store','workflow',
  'second-brain','second-brain-personal','second-brain-example','second-brain-export']) {
  if (!modules.has(name + '.mjs')) throw Error('Missing module: ' + name)
}
for (const name of ['second-brain.js','second-brain.css','brain-oauth.js']) {
  if (!assets.has(name)) throw Error('Missing UI file: ' + name)
}
const env = {...process.env, COPYFILE_DISABLE:'1'}
delete env.ZIPOPT
delete env.UNZIP
delete env.UNZIPOPT
fs.mkdirSync(output, {recursive:true})
const temp = fs.mkdtempSync(path.join(output, '.portable-'))
try {
  const ready = []
  for (const {platform,folder,extra} of releases) {
    const name = 'Oscar-IA-' + platform + '-portable'
    const dest = path.join(output,name+'.zip')
    if (fs.existsSync(dest)) throw Error('Destination already exists: ' + dest)
    const base = path.join(temp,name)
    fs.mkdirSync(path.join(base,'app','public'), {recursive:true})
    const inventory = {}
    function add(target, data, tracked=true) {
      if (folder === 'windows' && /\.(?:ps1|cmd|txt)$/.test(target)) {
        data = Buffer.from(data.toString('utf8').replace(/\r?\n/g, '\r\n'))
      }
      fs.writeFileSync(path.join(base,target),data,{flag:'wx',mode:target.endsWith('.sh')?0o755:0o644})
      if (tracked) inventory[target] = createHash('sha256').update(data).digest('hex')
    }
    for (const file of app) add('app/' + file, read(path.join(root,file)))
    add('app/portable-profile.mjs',read(path.join(here,'profile.mjs')))
    add('app/package.json',JSON.stringify({name:'oscar-ia-portable',version,private:true,type:'module'})+'\n')
    for (const file of extra) {
      const data = read(path.join(here,folder,file))
      const payload = file === 'README.txt' ? Buffer.from(data.toString('utf8').replaceAll('{version}',version)) : data
      add(file,payload,!/^install\./i.test(file))
    }
    if (folder === 'windows') add('icon.ico', read(path.join(root, 'desktop','icon.ico')))
    add('ICONS-LICENSE.txt',read(path.join(root,'ICONS-LICENSE.txt')))
    add('copy.mjs',read(path.join(here,'copy.mjs')),false)
    add('files.json',JSON.stringify(inventory,null,2)+'\n',false)
    const zip = path.join(temp, name+'.zip')
    execFileSync('zip',['-q','-X','-r',zip,name],{cwd:temp,env})
    execFileSync('unzip',['-tq',zip],{env})
    ready.push({zip,dest})
  }
  for (const {zip,dest} of ready) {
    fs.copyFileSync(zip,dest,fs.constants.COPYFILE_EXCL)
    console.log(dest)
  }
} finally { fs.rmSync(temp,{recursive:true,force:true}) }
