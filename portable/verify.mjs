// No downloads, installs on the host or server sockets. HOME points to a new temporary directory.
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync,execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'

const here = path.dirname(fileURLToPath(import.meta.url))
const temp = fs.mkdtempSync(path.join(here, '.check-'))
const home = path.join(temp, 'Essai utilisateur')
const env = {...process.env, HOME:home, USERPROFILE:home, XDG_DATA_HOME:path.join(home,'.local','share')}
for(const name of ['NODE_OPTIONS','NODE_PATH','UNZIP','UNZIPOPT']) delete env[name]
const run = (exe,args,opts={}) => execFileSync(exe,args,{env,encoding:'utf8',...opts})
const read = file=>fs.readFileSync(file,'utf8')
try {
  fs.mkdirSync(home)
  run(process.execPath,[path.join(here,'package.mjs'),temp])
  for (const platform of ['Windows','Linux']) {
    const dir = path.join(temp,'Oscar-IA-G-'+platform+'-portable')
    run('unzip',['-q',dir+'.zip','-d',temp])
    const inventory = JSON.parse(read(path.join(dir,'files.json')))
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
      assert.match(ps,/\$env:LOCALAPPDATA 'Oscar-IA-G'/)
      assert.match(ps,/\.CreateShortcut\(/)
      assert.match(ps,/\.Arguments = 'bridge.mjs --web'/)
      assert.match(ps,/\.WorkingDirectory = Join-Path \$dest 'app'/)
      assert.match(ps,/-lt 22/)
      assert.match(start,/node\.exe bridge\.mjs --web/)
      assert.doesNotMatch(ps+cmd+start,/executionpolicy|bypass|unblock-file|runas|invoke-webrequest|remove-item/i)
      assert.ok(fs.statSync(path.join(dir,'icon.ico')).size>500)
      console.log('Windows: archive, checksums, application JS, PowerShell and CMD structure OK. No Windows execution.')
      continue
    }
    const dest = path.join(home,'.local','share','oscar-ia-g')
    const shortcut = path.join(home,'.local','share','applications','oscar-ia-g.desktop')
    const shell = (opts={}) => spawnSync('/bin/sh',['install.sh'],{env,cwd:dir,encoding:'utf8',...opts})
    const fakeBin = path.join(temp,'bin')
    fs.mkdirSync(fakeBin)
    fs.writeFileSync(path.join(fakeBin,'node'),'#!/bin/sh\nexit 1\n',{mode:0o755})
    assert.notEqual(shell({env:{...env,PATH:fakeBin+':'+env.PATH}}).status,0)
    assert.equal(fs.existsSync(dest),false)
    const installed = shell()
    assert.equal(installed.status,0,installed.stderr)
    assert.match(read(shortcut),/Exec="[^"]+" bridge\.mjs --web/)
    assert.ok(read(shortcut).includes('Path='+dest+'/app\n'))
    for (const name of Object.keys(inventory)) assert.deepEqual(fs.readFileSync(path.join(dest,name)),fs.readFileSync(path.join(dir,name)))
    assert.equal(shell().status,1)
    const profile = JSON.parse(run(process.execPath,['bridge.mjs'],{cwd:path.join(dest,'app'),input:'{"id":1,"action":"init"}\n'}))
    assert.deepEqual(profile.value.projects,[])
    console.log('Linux: temporary installation with spaces in HOME, missing Node, shortcut, duplicate refusal and Node bridge OK.')
  }
} finally { fs.rmSync(temp,{recursive:true,force:true}) }
