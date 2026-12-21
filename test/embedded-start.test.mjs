import {test} from 'node:test'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {dirname, join} from 'node:path'
import {existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import assert from 'node:assert/strict'
import {checkBridge} from '../qa/embedded-start.mjs'

const src=dirname(dirname(fileURLToPath(import.meta.url)))
const mac={skip:process.platform!=='darwin',timeout:30000}
test('Mac diagnostic preview · local-only build excludes Node setup and guards its launch',()=>{
  const build=readFileSync(join(src,'mac','build.sh'),'utf8')
  const swift=readFileSync(join(src,'mac','Main.swift'),'utf8')
  assert.match(build,/elif .*OSCAR_LOCAL_ONLY.*!= 1 .*then\s+cp "\$src\/mac\/runtime-setup\.sh"/)
  assert.match(build,/if .*OSCAR_LOCAL_ONLY.*== 1 .*then\s+.*Add :OscarLocalOnly bool true/)
  const launch=swift.slice(swift.indexOf('if lightPreview {'),swift.indexOf('private func setupRuntime'))
  assert.match(launch,/nodePath\(\["\/opt\/homebrew\/bin", "\/usr\/local\/bin"\]\)[\s\S]*else if .*"OscarLocalOnly".*== true \{\s+return fail\(local\([\s\S]*\} else \{\s+setupRuntime\(script\)/)
  assert.equal(launch.match(/setupRuntime\(script\)/g)?.length,1)
})

test('Mac startup control only · development Node by absolute path · real init in two blank profiles',mac,async()=>{
  for (const dir of ['/usr/bin','/bin']) assert.ok(!existsSync(join(dir,'node')))
  for(const preview of [true,false]) await checkBridge(process.execPath,src,preview)
})
test('The source tree and development binary cannot certify an embedded app',mac,()=>{
  const result=spawnSync(process.execPath,[join(src,'qa/embedded-start.mjs'),src,'preview'],{
    env:{PATH:'/usr/bin:/bin'},timeout:10000,encoding:'utf8'
  })
  assert.equal(result.status,1)
  assert.match(result.stderr,/ERR_ASSERTION|ENOENT/)
})
test('Mac prepare rejects an incorrect archive before extraction or execution',
  {...mac,skip:process.platform!=='darwin'||process.arch!=='arm64'},()=>{
  const temp=mkdtempSync(join(tmpdir(),'oscar-reject-'))
  try{
    const folder=join(temp,'Documents','Skydive')
    mkdirSync(folder,{recursive:true})
    const archive=join(folder,'node-v24.24.0-darwin-arm64.tar.xz')
    writeFileSync(archive,'fixture')
    for (const flags of [[],[archive],['--diagnostic',archive],['--test-node',archive],['--build',archive]]) {
      const result=spawnSync('/bin/bash',[join(src,'Tester-Oscar.command'),...flags],{
        env:{PATH:'/usr/bin:/bin',HOME:temp,TMPDIR:temp},timeout:10000,encoding:'utf8'
      })
      assert.equal(result.status,1)
      assert.match(result.stderr,/Aucune extraction/)
      const output=result.stdout+result.stderr
      assert.doesNotMatch(output,/1\/5|codesign|\/Users\/|\/Volumes\/|\/private\/|\.oscar-local\./)
      assert.ok(!output.includes(temp))
      assert.ok(!output.includes(src))
    }
  } finally {rmSync(temp,{recursive:true,force:true})}
})

test('Mac diagnostics · unknown or conflicting modes are rejected before file access',
  {...mac,skip:process.platform!=='darwin'||process.arch!=='arm64'},()=>{
  const temp=mkdtempSync(join(tmpdir(),'oscar-options-'))
  try{
    for (const flags of [['--unknown'],['--build','--diagnostic'],['--diagnostic','--test-node'],['--test-node','a','b']]){
      const result=spawnSync('/bin/bash',[join(src,'Tester-Oscar.command'),...flags],{
        env:{PATH:'/usr/bin:/bin',HOME:temp,TMPDIR:temp},timeout:10000,encoding:'utf8'
      })
      assert.equal(result.status,1)
      assert.match(result.stderr,/Option inconnue|un seul mode/)
      assert.doesNotMatch(result.stdout+result.stderr,/Archive locale|1\/5|codesign|Compilation du paquet/)
    }
  }finally{rmSync(temp,{recursive:true,force:true})}
})

test('Mac diagnostics · control order and explicit opt-in before Node or compilation',()=>{
  const launch=readFileSync(join(src,'Tester-Oscar.command'),'utf8')
  const prepare=readFileSync(join(src,'mac','prepare-private.sh'),'utf8')
  assert.match(launch,/if \[\[ \$# == 0 \]\]; then set -- --diagnostic; fi/)
  const controls=['mode=--diagnostic','/usr/bin/mktemp -d /tmp/.oscar-local.', '/usr/bin/shasum -a 256 -c -',
    '/usr/bin/tar -xf archive.tar.xz','if ! check_signature "$release/bin/node"', 'if ! check_signature -R=',
    '\napple_control || fail', 'if [[ $mode == --diagnostic ]]','exit 0','if [[ $mode == --test-node ]]',
    'HOME="$stage/version-home" TMPDIR="$stage/version-tmp" PATH=/usr/bin:/bin','"$OSCAR_NODE" --version',
    'exit 0','[[ $mode == --build ]] || fail','/bin/bash "$src/mac/build.sh"']
  let cursor=0
  for(const control of controls){
    const i=prepare.indexOf(control,cursor)
    assert.ok(i>=cursor,control)
    cursor=i+control.length
  }
})
