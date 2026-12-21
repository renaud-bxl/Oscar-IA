import test from 'node:test'
import assert from 'node:assert/strict'

// Model of the reported Base44 predicates, not a production observation.
// Each list represents a possible result order before LIMIT 1. No identifiers.
function compare(screenOrder, connectOrder=screenOrder) {
  const screen=screenOrder.filter(r=>r.createdBySession || r.ownedBySession)
  const connect=connectOrder.filter(r=>r.ownerPresent ? r.ownedByCaller : r.createdByCaller)
  const [shown]=screen, [selected]=connect
  return {
    screenFound:!!shown, connectFound:!!selected,
    screenMultiple:screen.length>1, connectMultiple:connect.length>1,
    sameRow:!!shown && shown===selected,
    // Compare stored flags, not how the page might render a non-boolean.
    screenRead:shown?.read===true, screenWrite:shown?.write===true,
    canRead:selected?.read===true, canWrite:selected?.write===true
  }
}

const granted=()=>({ownerPresent:true,ownedBySession:true,ownedByCaller:true,
  createdBySession:false,createdByCaller:false,read:true,write:true})

test('Base44 hypothesis · matching owner or owner absent and matching creator',()=>{
  const legacy={...granted(),ownerPresent:false,ownedBySession:false,ownedByCaller:false,
    createdBySession:true,createdByCaller:true}
  for(const row of [granted(),legacy]){
    const result=compare([row])
    assert.ok(result.sameRow && result.canRead && result.canWrite)
  }
})

test('Base44 hypothesis · creator matches but an explicit owner differs',()=>{
  const row={...granted(),ownedBySession:false,ownedByCaller:false,
    createdBySession:true,createdByCaller:true}
  const result=compare([row])
  assert.ok(result.screenRead && result.screenWrite)
  assert.ok(!result.connectFound && !result.sameRow && !result.canRead && !result.canWrite)
})

test('Base44 hypothesis · different sessions can select distinct single matches',()=>{
  const screenOnly={...granted(),ownedByCaller:false}
  const callerOnly={...granted(),ownedBySession:false,read:false,write:false}
  const result=compare([screenOnly,callerOnly])
  assert.ok(result.screenFound && result.connectFound && !result.sameRow)
  assert.ok(!result.screenMultiple && !result.connectMultiple)
  assert.ok(result.screenRead && result.screenWrite && !result.canRead && !result.canWrite)
})

test('Base44 hypothesis · duplicate candidates and different first results',()=>{
  const on=granted(), off={...granted(),read:false,write:false}
  const result=compare([on,off],[off,on])
  assert.ok(result.screenMultiple && result.connectMultiple && !result.sameRow)
  assert.ok(result.screenRead && result.screenWrite && !result.canRead && !result.canWrite)
  assert.ok(compare([on,off]).sameRow)
  // Equal flags on different records must not count as a shared record.
  const twin=granted()
  assert.equal(compare([on,twin],[twin,on]).sameRow,false)
})

test('Base44 hypothesis · missing permission or missing flags grant nothing',()=>{
  const empty=compare([])
  assert.ok(Object.values(empty).every(value=>value===false))
  const missing=compare([{ownerPresent:true,ownedBySession:true,ownedByCaller:true}])
  assert.ok(missing.sameRow && !missing.canRead && !missing.canWrite)
})

test('Base44 hypothesis · each flag must be the boolean true',()=>{
  for(const value of [false,null,1,'true','false']){
    const readOnly=compare([{...granted(),write:value}])
    const writeOnly=compare([{...granted(),read:value}])
    assert.ok(readOnly.canRead && !readOnly.canWrite)
    assert.ok(!writeOnly.canRead && writeOnly.canWrite)
  }
})
