import test from 'node:test'
import assert from 'node:assert/strict'
import {cliPresence} from '../cli-presence.mjs'

// No host probes, client processes, accounts, credentials or application launches.
const embedded='Genspark Super App.app/Contents/Resources/opencode/gencode'
const absent={found:false,signature:'unknown',wrapper:false}
const wrapper={found:true,signature:'unknown',wrapper:true}
const present=signature=>({found:true,signature,wrapper:false})

function fixture(platform,entries={},files={}){
  const windows=platform==='win32'
  const home=windows?'C:\\Users\\Fiction':'/home/fiction'
  const paths=[],commands=[],variables=[]
  const env=new Proxy(entries,{get(target,name){variables.push(name);return target[name]}})
  const lookup=file=>{
    const item=files[file]
    if(!item)throw Object.assign(Error('PRIVATE '+file),{code:'ENOENT'})
    if(item.fails)throw Error('PRIVATE '+file)
    return item
  }
  const fs={
    async stat(file){
      paths.push(file)
      const item=lookup(file)
      return {isFile:()=>!item.directory,isDirectory:()=>!!item.directory}
    },
    async realpath(file){return lookup(file).target??file},
    async access(file){if(lookup(file).blocked)throw Error('PRIVATE '+file)}
  }
  async function execFile(command,args,options){
    commands.push({command,args,options})
    const error=lookup(args[2]).error
    if(error)throw Object.assign(Error('PRIVATE '+args[2]),error)
    return {stdout:'PRIVATE',stderr:'PRIVATE'}
  }
  const scan=async()=>{
    const result=await cliPresence({platform,home,env,fs,execFile})
    assert.deepEqual(Object.keys(result).sort(),['embedded','gencode','muse','museApp','platform'])
    assert.ok(!/PRIVATE|Fiction|fiction|ready|connected|[\\/]/.test(JSON.stringify(result)))
    assert.ok(variables.every(key=>['PATH','Path','path','APPDATA','LOCALAPPDATA','ProgramFiles'].includes(key)))
    for(const {command,args,options} of commands){
      assert.equal(platform,'darwin')
      assert.equal(command,'/usr/bin/codesign')
      assert.deepEqual(args,['--verify','--strict',args[2]])
      assert.ok(args[2].startsWith('/'))
      assert.equal(options.shell,false)
      assert.ok(options.timeout>0)
      assert.deepEqual(options.env,{PATH:'/usr/bin:/bin',LANG:'C'})
    }
    return result
  }
  return {scan,paths,commands}
}

test('Présence · Mac, applications distinctes des CLI, y compris via un lien du PATH',async()=>{
  const app='/Applications/'+embedded
  const f=fixture('darwin',{PATH:'/Applications/Muse.app/Contents/MacOS:/usr/local/bin'},{
    '/Applications/Muse.app':{directory:true},
    '/Applications/Muse.app/Contents/MacOS/muse':{},
    '/usr/local/bin/gencode':{target:app},
    [app]:{}
  })
  assert.deepEqual(await f.scan(),{platform:'darwin',gencode:absent,muse:absent,museApp:true,
    embedded:{found:true,signature:'valid'}})
  assert.deepEqual(f.commands.map(c=>c.args[2]),[app])
  assert.ok(!f.paths.includes('/Applications/Muse.app/Contents/MacOS/muse'))
})

test('Présence · Mac, application utilisateur et intégration embarquée vérifiées séparément',async()=>{
  const app='/home/fiction/Applications/'+embedded
  const f=fixture('darwin',{PATH:''},{
    '/home/fiction/Applications/Muse.app':{directory:true},
    [app]:{error:{code:1}},
    '/opt/homebrew/bin/gencode':{target:'/opt/homebrew/Cellar/gencode/1/bin/gencode'},
    '/opt/homebrew/Cellar/gencode/1/bin/gencode':{},
    '/home/fiction/.local/bin/muse':{error:{code:'ENOENT'}}
  })
  const view=await f.scan()
  assert.equal(view.museApp,true)
  assert.deepEqual(view.gencode,present('valid'))
  assert.deepEqual(view.muse,present('unknown'))
  assert.deepEqual(view.embedded,{found:true,signature:'failed'})
  assert.equal(f.commands.length,3)
})

test('Présence · aucun contournement de la première signature invalide ou non vérifiable',async()=>{
  const f=fixture('darwin',{PATH:'::.:relative:/custom/bin:/other/bin'},{
    '/custom/bin/gencode':{error:{code:1}},'/other/bin/gencode':{},
    '/custom/bin/muse':{error:{killed:true,signal:'SIGTERM'}},'/usr/local/bin/muse':{}
  })
  const view=await f.scan()
  assert.deepEqual(view.gencode,present('failed'))
  assert.deepEqual(view.muse,present('unknown'))
  assert.equal(f.commands.length,2)
  assert.ok(f.paths.every(file=>file.startsWith('/') && !file.includes('relative')))
  assert.ok(f.commands.every(c=>c.args[2].startsWith('/custom/bin/')))
})

test('Présence · Linux, PATH absolu et repli local, aucune commande',async()=>{
  const f=fixture('linux',{PATH:'::.:../tools://server/share:/opt/clients'},{
    '/opt/clients/muse':{},'/home/fiction/.local/bin/gencode':{}
  })
  assert.deepEqual(await f.scan(),{platform:'linux',gencode:present('unknown'),muse:present('unknown'),
    embedded:{found:false,signature:'unknown'},museApp:false})
  assert.ok(f.paths.every(file=>/^\/[^/]/.test(file) && !file.includes('..')))
  assert.equal(f.commands.length,0)
})

test('Présence · Windows, fichiers .exe et wrappers npm signalés séparément',async()=>{
  const f=fixture('win32',{Path:';.;relative;C:tools;\\\\server\\share;"D:\\Code tools"',APPDATA:'E:\\Roaming'},{
    'D:\\Code tools\\gencode.exe':{},'E:\\Roaming\\npm\\muse.cmd':{}
  })
  const view=await f.scan()
  assert.deepEqual(view.gencode,present('unknown'))
  assert.deepEqual(view.muse,wrapper)
  assert.ok(f.paths.every(file=>/^[A-Z]:\\/.test(file)))
  assert.equal(f.commands.length,0)
})

test('Présence · Windows, les lanceurs PowerShell ou batch sur le PATH restent bloqués',async()=>{
  const f=fixture('win32',{PATH:'D:\\npm'},{
    'D:\\npm\\gencode.bat':{},'D:\\npm\\muse.ps1':{},
    'C:\\Users\\Fiction\\.local\\bin\\muse.exe':{}
  })
  const view=await f.scan()
  assert.deepEqual(view.gencode,wrapper)
  assert.deepEqual(view.muse,wrapper)
  assert.equal(f.commands.length,0)
})

test('Présence · Windows, binaire et lanceur voisins, recherche locale sans PATH',async()=>{
  const f=fixture('win32',{},{
    'C:\\Users\\Fiction\\.local\\bin\\muse.exe':{},
    'C:\\Users\\Fiction\\.local\\bin\\muse.cmd':{}
  })
  assert.deepEqual((await f.scan()).muse,present('unknown'))
  assert.equal(f.commands.length,0)
})

test('Présence · scripts npm, dossiers, fichiers sans accès et liens cassés exclus des binaires',async()=>{
  const f=fixture('darwin',{PATH:'/scripts:/tools'},{
    '/scripts/gencode':{target:'/scripts/node_modules/gencode/cli.js'},
    '/scripts/muse':{directory:true},'/tools/muse':{blocked:true},
    '/usr/local/bin/muse':{fails:true},'/opt/homebrew/bin/muse':{target:'/missing/muse'}
  })
  const view=await f.scan()
  assert.deepEqual(view.gencode,wrapper)
  assert.deepEqual(view.muse,absent)
  assert.equal(f.commands.length,0)
})

test('Présence · aucune application ou signature supposée en l’absence de candidats',async()=>{
  for(const platform of ['darwin','linux','win32']){
    const f=fixture(platform)
    assert.deepEqual(await f.scan(),{platform,gencode:absent,muse:absent,
      embedded:{found:false,signature:'unknown'},museApp:false})
    assert.equal(f.commands.length,0)
  }
})
