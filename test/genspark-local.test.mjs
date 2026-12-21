import test from 'node:test'
import assert from 'node:assert/strict'
import {inspectGenspark} from '../genspark-local.mjs'

// All OS data is synthetic. No application, executable or home is inspected.
const command={localOnly:true}
const relative='Applications/Genspark Super App.app/Contents/Resources/opencode/gencode'
const home='/fixture'
const platform='darwin'
const apps=async()=>[
  {name:'other',installed:false,running:true,account:'fixture',connected:true},
  {installed:true,running:false},
  {installed:false,running:false}
]

test('Genspark · aucune inspection sans demande locale stricte ou hors macOS',async()=>{
  let probes=0
  const count=async()=>{probes++}
  const options={platform,home,apps:count,probe:count}
  for(const payload of [null,{},false,{localOnly:1},{localOnly:false},
    {...command,path:'other'},{...command,launch:true},Object.create(command)]){
    await assert.rejects(inspectGenspark(payload,options),/locale/)
  }
  const other=await inspectGenspark(command,{...options,platform:'linux'})
  assert.deepEqual(other,{supported:false,connected:false,apps:[],embedded:null,cli:null,gsk:null})
  assert.equal(probes,0)
})

for(const path of ['/'+relative,home+'/'+relative])test('Genspark · GenCode intégré au bundle '+path.split('/')[1]+' sans connexion',async()=>{
  const seen=[]
  const probe=async file=>{seen.push(file);return file===path}
  const result=await inspectGenspark(command,{platform,home,apps,probe})
  assert.deepEqual(result,{
    supported:true,connected:false,embedded:true,cli:false,gsk:false,
    apps:[
      {name:'Genspark Super App',installed:true,running:true},
      {name:'Genspark',installed:true,running:false},
      {name:'Genspark Speakly',installed:false,running:false}
    ]
  })
  const bins=['/opt/homebrew/bin/','/usr/local/bin/',home+'/.local/bin/']
  assert.deepEqual(seen,[...new Set(['/'+relative,path]),...bins.map(d=>d+'gencode'),...bins.map(d=>d+'gsk')])
  assert.ok(!JSON.stringify(result).includes(path))
})

test('Genspark · applications inconnues, CLI autonomes détectées séparément, aucun compte',async()=>{
  const none=async()=>{throw Error('private data')}
  for(const name of ['gsk','gencode']){
    const probe=async file=>file===home+'/.local/bin/'+name
    const result=await inspectGenspark(command,{platform,home,apps:none,probe})
    assert.equal(result.cli,name==='gencode')
    assert.equal(result.gsk,name==='gsk')
    assert.equal(result.embedded,false)
    assert.equal(result.connected,false)
    assert.ok(result.apps.every(a=>a.installed===null&&a.running===null))
    assert.doesNotMatch(JSON.stringify(result),/private data/)
  }
})

test('Genspark · distinguer un accès indéterminé d’une commande absente',async()=>{
  const probe=async file=>{
    if(file==='/usr/local/bin/gencode')return true
    const code=file.includes('homebrew')?'EACCES':'ENOENT'
    throw Object.assign(Error('private path'),{code})
  }
  const result=await inspectGenspark(command,{platform,home,apps,probe})
  assert.equal(result.cli,true)
  assert.equal(result.gsk,null)
  assert.equal(result.embedded,false)
  assert.equal(result.connected,false)
  assert.doesNotMatch(JSON.stringify(result),/private path/)
})
