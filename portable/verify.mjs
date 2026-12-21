// No downloads, installs on the host or server sockets. HOME points to a new temporary directory.
import fs from 'node:fs'
import path from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {spawnSync,execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const here = path.dirname(fileURLToPath(import.meta.url))
const temp = fs.mkdtempSync(path.join(tmpdir(), 'oscar-check-'))
const home = path.join(temp, 'Essai utilisateur')
const env = {...process.env, HOME:home, USERPROFILE:home, XDG_DATA_HOME:path.join(home,'.local','share')}
for(const name of ['NODE_OPTIONS','NODE_PATH','UNZIP','UNZIPOPT','ZIPINFO','ZIPINFOOPT','OSCAR_PREVIEW']) delete env[name]
const run = (exe,args,opts={}) => execFileSync(exe,args,{env,encoding:'utf8',...opts})
const read = file=>fs.readFileSync(file,'utf8')
const root = path.dirname(here)
const version = JSON.parse(read(path.join(root,'package.json'))).version
// Optionally compare existing ZIPs with a fresh build. Never run their contents.
function checkProvided(dir) {
  const zip = path.resolve(process.argv[2],path.basename(dir)+'.zip')
  const names = file => run('unzip',['-Z1',file]).trimEnd().split('\n').sort()
  const entries = names(dir+'.zip')
  assert.deepEqual(names(zip),entries)
  run('unzip',['-tq',zip])
  for (const entry of entries) {
    if (entry.endsWith('/')) continue
    const data = run('unzip',['-p',zip,entry],{encoding:'buffer',maxBuffer:8*1024*1024})
    assert.ok(data.equals(fs.readFileSync(path.join(temp,entry))),'ZIP differs from sources: '+entry)
  }
  console.log(path.basename(zip)+' matches version '+version+' ('+entries.length+' entries).')
}
function checkProfile(dir) {
  const input = '{"id":1,"action":"init"}\n'
  const profile = JSON.parse(run(process.execPath,['--import','./portable-profile.mjs','bridge.mjs'],{cwd:path.join(dir,'app'),input}))
  assert.deepEqual(profile.value.projects,[])
  assert.equal(profile.value.base,path.join(home,'.oscar-ia-portable-'+version,'Oscar IA'))
  assert.equal(fs.existsSync(path.join(home,'.oscar-ia')),false)
}
try {
  fs.mkdirSync(home)
  run(process.execPath,[path.join(here,'package.mjs'),temp])
  for (const platform of ['Windows','Linux']) {
    const dir = path.join(temp,'Oscar-IA-'+platform+'-portable')
    run('unzip',['-q',dir+'.zip','-d',temp])
    if (process.argv[2]) checkProvided(dir)
    const inventory = JSON.parse(read(path.join(dir,'files.json')))
    assert.equal(JSON.parse(read(path.join(dir,'app','package.json'))).version,version)
    assert.ok(read(path.join(dir,'README.txt')).includes('.oscar-ia-portable-'+version))
    assert.ok(inventory['app/portable-profile.mjs'])
    const modules = fs.readdirSync(root).filter(name=>name.endsWith('.mjs')&&name!=='verify-local.mjs')
    const assets = fs.readdirSync(path.join(root,'public')).filter(name=>/\.(html|js|css|svg)$/.test(name))
    for (const file of [...modules,...assets.map(name=>'public/'+name)]) {
      assert.ok(inventory['app/'+file],'Missing '+file)
      assert.ok(fs.readFileSync(path.join(dir,'app',file)).equals(fs.readFileSync(path.join(root,file))),file)
    }
    for (const [file, hash] of Object.entries(inventory)) {
      const data = fs.readFileSync(path.join(dir,file))
      assert.equal(createHash('sha256').update(data).digest('hex'),hash)
      if (/\.(?:mjs|js)$/.test(file)) run(process.execPath,['--check',path.join(dir,file)])
    }
    assert.ok(inventory['app/store.mjs'])
    assert.ok(!inventory['app/verify-local.mjs'])
    if (platform === 'Windows') {
      const ps = read(path.join(dir,'Install.ps1'))
      const cmd = read(path.join(dir,'Install.cmd'))
      const start = read(path.join(dir,'Start.cmd'))
      assert.match(cmd,/powershell\.exe".*-File "%~dp0Install.ps1"/)
      assert.match(ps,/\$env:LOCALAPPDATA 'Oscar-IA'/)
      assert.match(ps,/\.CreateShortcut\(/)
      assert.match(ps,/\.Arguments = '--import \.\/portable-profile\.mjs bridge\.mjs --web'/)
      assert.match(ps,/\.WorkingDirectory = Join-Path \$dest 'app'/)
      assert.match(ps,/-lt 22/)
      assert.match(start,/node\.exe --import \.\/portable-profile\.mjs bridge\.mjs --web/)
      assert.doesNotMatch(ps+cmd+start,/executionpolicy|bypass|unblock-file|runas|invoke-webrequest|remove-item/i)
      assert.ok(fs.statSync(path.join(dir,'icon.ico')).size>500)
      checkProfile(dir)
      console.log('Windows: archive, checksums, application JS, PowerShell and CMD structure OK. No Windows execution.')
      continue
    }
    const dest = path.join(home,'.local','share','oscar-ia')
    const shortcut = path.join(home,'.local','share','applications','oscar-ia.desktop')
    const shell = (opts={}) => spawnSync('/bin/sh',['install.sh'],{env,cwd:dir,encoding:'utf8',...opts})
    const fakeBin = path.join(temp,'bin')
    fs.mkdirSync(fakeBin)
    fs.writeFileSync(path.join(fakeBin,'node'),'#!/bin/sh\nexit 1\n',{mode:0o755})
    assert.notEqual(shell({env:{...env,PATH:fakeBin+':'+env.PATH}}).status,0)
    assert.equal(fs.existsSync(dest),false)
    const installed = shell()
    assert.equal(installed.status,0,installed.stderr)
    assert.match(read(shortcut),/Exec="[^"]+" --import \.\/portable-profile\.mjs bridge\.mjs --web/)
    assert.match(read(path.join(dest,'Start.sh')),/exec node --import \.\/portable-profile\.mjs bridge\.mjs --web/)
    assert.ok(read(shortcut).includes('Path='+dest+'/app\n'))
    for (const name of Object.keys(inventory)) assert.deepEqual(fs.readFileSync(path.join(dest,name)),fs.readFileSync(path.join(dir,name)))
    assert.equal(shell().status,1)
    checkProfile(dest)
    console.log('Linux: temporary installation with spaces in HOME, missing Node, shortcut, duplicate refusal and Node bridge OK.')
  }
} finally { fs.rmSync(temp,{recursive:true,force:true}) }
