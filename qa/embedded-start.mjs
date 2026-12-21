// One real stdio startup, isolated HOME. Never imports a simulated provider.
// Launch with the verified embedded Node binary and a system-only PATH.
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createInterface} from 'node:readline'
import {existsSync, mkdtempSync, realpathSync, rmSync, lstatSync} from 'node:fs'
import {join, resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {tmpdir} from 'node:os'

export async function checkBridge(binary, resources, preview) {
  // The caller must pass absolute paths. Never look up an alternate node.
  assert.equal(resolve(binary), binary)
  assert.equal(resolve(resources), resources)
  const home=mkdtempSync(join(tmpdir(),'oscar-blank-home-'))
  const env={HOME:home, TMPDIR:home, PATH:'/usr/bin:/bin', OSCAR_MAC_DESKTOP:'1', OSCAR_PREVIEW:preview?'1':'0'}
  if(preview)env.OSCAR_HOME=join(home,'.oscar-ia-preview-v2b10')
  const child=spawn(binary,[join(resources,'bridge.mjs')],{
    env, cwd:resources, stdio:['pipe','pipe','ignore']
  })
  const timeout=setTimeout(()=>child.kill('SIGKILL'),15000)
  const closed=once(child,'close')
  const lines=createInterface({input:child.stdout})
  try {
    const reply=Promise.race([
      once(lines,'line').then(([line])=>JSON.parse(line)),
      closed.then(()=>{throw Error('Bridge exited without a response')})
    ])
    child.stdin.on('error',()=>{})
    child.stdin.write(JSON.stringify({id:'startup',action:'init',payload:{}})+'\n')
    const result=await reply
    assert.equal(result.id,'startup')
    assert.ok(!result.error)
    assert.deepEqual(result.value.projects,[])
    assert.deepEqual(result.value.settings,preview?{done:true,lang:'fr'}:{})
    assert.equal(result.value.base,join(home,preview?'Oscar IA Aperçu V2 bêta 10':'Oscar IA'))
    child.stdin.end()
    assert.deepEqual(await closed,[0,null])
  } finally {
    clearTimeout(timeout)
    lines.close()
    if(child.exitCode===null && child.signalCode===null) child.kill('SIGKILL')
    await closed.catch(()=>{})
    rmSync(home,{recursive:true,force:true})
  }
}

if (process.argv[1] && realpathSync(process.argv[1])===realpathSync(fileURLToPath(import.meta.url))) {
  assert.equal(process.platform,'darwin')
  assert.equal(process.arch,'arm64')
  assert.equal(process.version,'v24.24.0')
  assert.equal(process.env.PATH,'/usr/bin:/bin')
  for(const dir of process.env.PATH.split(':')) assert.ok(!existsSync(join(dir,'node')))
  const app=realpathSync(process.argv[2])
  const resources=join(app,'Contents/Resources')
  const binary=join(resources,'runtime/node')
  assert.ok(lstatSync(binary).isFile())
  assert.equal(realpathSync(binary),binary)
  assert.equal(realpathSync(process.execPath),binary)
  assert.ok(!existsSync(join(resources,'runtime-setup.sh')))
  assert.ok(lstatSync(join(resources,'runtime/LICENSE')).isFile())
  assert.ok(['preview','release'].includes(process.argv[3]))
  await checkBridge(binary,resources,process.argv[3]==='preview')
  console.log('OK · embedded '+process.version+' arm64 · no node on PATH · init/empty home · clean shutdown')
}
