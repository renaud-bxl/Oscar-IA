import {keySandbox} from './second-brain-key.mjs'
import {projectEntries,cleanText} from './second-brain-export.mjs'
import {randomUUID} from 'node:crypto'
import {isDeepStrictEqual as same} from 'node:util'

const expiry = 5 * 60_000
const changed = 'Second Brain · sélection expirée ou modifiée. Vérifie à nouveau l’aperçu.'
const denied = 'Second Brain · accès non vérifié ou trop large. Connexion bloquée.'
const invalid = 'Second Brain · données non conformes. Opération bloquée.'
const ensure = (ok,reason=invalid)=>{if(!ok)throw Error(reason)}
const plain = (s,max)=>typeof s==='string' && s.trim() && s.length<=max && s.isWellFormed() &&
  !/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f\u202a-\u202e\u2066-\u2069]/u.test(s)
const line = (s,max)=>plain(s,max) && !/[\r\n\t]/.test(s)
const keys = (value,expected)=>value && typeof value==='object' &&
  !Array.isArray(value) && same(Object.keys(value).sort(),expected.split(' ').sort())
const safeText = s=>ensure(cleanText(s),
  'Second Brain · identifiant sensible possible. Retire-le avant de continuer.')
const userTeam = p=>p.team.map(({id,mode,model})=>({id,mode,model}))
const sharedNotes = p=>p.notes.filter(n=>n.shared===true).map(({title,body})=>({title,body}))
const budget = (p,memories)=>ensure([...sharedNotes(p),...memories].map(m=>m.title+'\n'+m.body).join('\n\n').length<=4000,
  'Second Brain · limite cumulée de 4 000 caractères avec les notes partagées.')
// Bind consent to what will actually reach the team, including any previous
// deliverables explicitly selected in the mission dialog.
function binding(p,{previous,approvePlan,budget}={}){
  ensure(!previous || line(previous,128),changed)
  ensure(budget===undefined || Number.isInteger(budget) && budget>=1 && budget<=25,changed)
  const prior=previous && p.sessions?.find(s=>s.id===previous && s.status==='approved')
  const files=prior?.files?.map(({path,content})=>({path,content}))||[]
  ensure(!previous || files.length && files.reduce((n,f)=>n+f.content.length,0)<=10000,changed)
  return {id:p.id,root:p.root,brief:p.brief,team:userTeam(p),notes:sharedNotes(p),updated:p.updated,
    previous:previous||'',files,approvePlan:approvePlan===true,budget:budget??19+Math.max(2,p.team.length)}
}
function selectedNote(p,noteId){
  const found=p.notes.filter(n=>n.id===noteId)
  ensure(typeof noteId==='string' && found.length===1,changed)
  const {title,body,shared}=found[0]
  ensure(line(title,100) && plain(body,4000),'Second Brain · titre ou texte invalide. Maximum 4 000 caractères par note.')
  safeText(title+'\n'+body)
  return {title,body,private:shared!==true}
}

export const brainActions = new Set(['sbStatus','sbConnect','sbDisconnect','sbDiscard','sbPrepareBatch','sbCommitBatch','sbPrepareSearch','sbSearch',
  'sbPrepareLookup','sbPrepareRead','sbPrepareWrite','sbCommitWrite','sbSimulate'])

// The only injectable dependency is owned by the Node host. Never accept
// endpoints, profiles, tool names, user identities or raw payloads over RPC.
export function secondBrain({connector,clock=Date.now,simulateBatch=false}={}){
  if(connector?.personal===true){
    // Keep the existing OAuth/MCP path independent. No personal search can
    // become a mission input, and the sample cannot acquire write access.
    const demo=secondBrain({clock,simulateBatch})
    let sample,epoch=0
    function disconnect(){epoch++;sample=null;demo.disconnect();connector.disconnect()}
    return {disconnect,
      async handle(action,d,p,latest){
        if(action==='sbConnect'){
          disconnect()
          if(d.mode==='demo'){
            const generation=epoch
            const result=await demo.handle(action,d,p,latest)
            ensure(epoch===generation,changed)
            sample={id:p.id,root:p.root}
            return result
          }
        }
        if(sample?.id===p.id&&sample.root===p.root){
          if(action==='sbDisconnect')sample=null
          return demo.handle(action,d,p,latest)
        }
        if(p.demo&&p.id!=='sb-example')return demo.handle(action,d,p,latest)
        return connector.handle(action,d,p,latest)
      },
      async forMission(){throw Error('Second Brain · les souvenirs consultés avec la clé Oscar restent hors des missions.')}
    }
  }
  let session, pending, timer, connecting, busy=false
  function reset(){
    clearTimeout(timer)
    pending=undefined
  }
  function disconnect(){
    reset()
    connecting?.abort()
    connecting=undefined
    const old=session
    session=undefined
    old?.client.close()
  }
  const matches = p=>session?.project===p.id && session.root===p.root
  function status(p){
    const active=matches(p) && session.account?session:null
    return {read:!p.demo && connector?.available('read')===true,
      write:!p.demo && connector?.available('write')===true,
      mode:active?.mode||'off',account:active?.account.accountLabel||''}
  }
  function active(p,mode){
    ensure(matches(p) && session.account && (session.mode===mode || session.mode==='demo'),denied)
    return session
  }
  async function call(s,name,args){
    ensure(session===s,changed)
    try{
      const data=await s.client.call(name,args)
      ensure(session===s)
      return data
    }catch{
      if(session===s)disconnect()
      throw Error(name==='oscar_create'?'Second Brain · envoi non confirmé. Vérifie la destination avant tout nouvel essai.':
        'Second Brain · session interrompue. Vérifie les droits et reconnecte-toi.')
    }
  }
  async function identity(s){
    const value=await call(s,'oscar_identity',{})
    if(!keys(value,'accountId accountLabel access') || !line(value.accountId,128) ||
       !line(value.accountLabel,120) || value.access!==s.mode || (s.account && !same(value,s.account))){
      disconnect()
      throw Error(denied)
    }
    return structuredClone(value)
  }
  async function connect(p,mode){
    ensure(mode==='demo'||((mode==='read'||mode==='write') && status(p)[mode]),denied)
    disconnect()
    const control=connecting=new AbortController()
    try{
      const client=mode==='demo'?keySandbox():await connector.open(mode,control.signal)
      if(control.signal.aborted){client.close();throw Error(denied)}
      const s=session={client,mode,project:p.id,root:p.root,results:new Map(),sent:new Set()}
      s.account=await identity(s)
      return status(p)
    }catch{
      disconnect()
      throw Error(denied)
    }finally{connecting=undefined}
  }
  function prepare(s,kind,fields,view){
    ensure(s===session,changed)
    reset()
    const ref=randomUUID()
    pending={s,kind,ref,until:clock()+expiry,...fields}
    timer=setTimeout(reset,expiry)
    timer.unref()
    return structuredClone({ref,account:s.account.accountLabel,mode:s.mode,...view})
  }
  function take(s,d,kind){
    ensure(d?.confirmed===true && pending?.s===s && pending.kind===kind && pending.ref===d.ref,changed)
    const item=pending
    reset() // consume synchronously before any I/O, even on failure
    ensure(clock()<item.until,changed)
    return item
  }
  async function read(s,p,records,until){
    const memories=[]
    for(const record of records){
      await identity(s)
      ensure(clock()<until,changed)
      const m=await call(s,'oscar_read',{id:record.id})
      ensure(keys(m,'id title body allowedProviders') && m.id===record.id && m.title===record.title &&
        plain(m.body,4000) && Array.isArray(m.allowedProviders) && m.allowedProviders.length<=32 &&
        m.allowedProviders.every(x=>line(x,40) && /^[a-z0-9_-]+$/i.test(x)),invalid)
      if(s.mode!=='demo'){
        ensure(!p.demo && p.team.length && p.team.every(t=>t.mode!=='relay' && m.allowedProviders.includes(t.id)),
          'Second Brain · souvenir interdit à au moins un participant de cette mission.')
      }
      safeText(m.title+'\n'+m.body)
      memories.push({title:m.title,body:m.body})
    }
    budget(p,memories)
    return memories
  }

  async function perform(action,d,p,latest){
    if(action==='sbConnect'){
      ensure(keys(d,d.id===undefined?'mode':'id mode'),denied)
      return connect(p,d.mode)
    }
    if(action==='sbPrepareBatch'||action==='sbCommitBatch'){
      const s=active(p,'write')
      ensure(simulateBatch&&p.demo===true&&p.id==='sb-example'&&s.mode==='demo',denied)
      if(action==='sbPrepareBatch'){
        reset()
        ensure(keys(d,'id selection'))
        const selection=structuredClone(d.selection)
        const all=projectEntries(p,selection)
        const entries=all.filter(item=>!s.sent.has(JSON.stringify(item)))
        ensure(entries.length,'Cette sélection a déjà été simulée.')
        return prepare(s,'batch',{selection,all,entries},{entries,private:entries.some(e=>e.group==='private')})
      }
      ensure(keys(d,'id ref confirmed privateConfirmed'))
      const item=take(s,d,'batch')
      ensure(!item.entries.some(e=>e.group==='private')||d.privateConfirmed===true,'Confirme les notes privées.')
      ensure(same(projectEntries(latest(),item.selection),item.all),changed)
      await identity(s)
      for(const entry of item.entries){
        const {title,body}=entry,requestId=randomUUID()
        ensure(clock()<item.until&&matches(latest()),changed)
        const result=await call(s,'oscar_create',{title,body,requestId})
        ensure(result.created===true&&result.requestId===requestId)
        s.sent.add(JSON.stringify(entry))
      }
      return {simulated:item.entries.length,automatic:false}
    }
    if(action==='sbPrepareWrite'){
      const s=active(p,'write')
      reset()
      const note=selectedNote(p,d.noteId)
      return prepare(s,'write',{note,noteId:d.noteId},note)
    }
    if(action==='sbCommitWrite'){
      const s=active(p,'write'),item=take(s,d,'write')
      const {title,body}=item.note
      ensure(!item.note.private || d.privateConfirmed===true,'Confirme le partage de cette note privée.')
      ensure(same(selectedNote(p,item.noteId),item.note),changed)
      await identity(s)
      const current=latest()
      ensure(matches(current) && same(selectedNote(current,item.noteId),item.note) && clock()<item.until,changed)
      const requestId=randomUUID()
      const result=await call(s,'oscar_create',{title,body,requestId})
      ensure(keys(result,'created requestId') && result.created===true && result.requestId===requestId,
        'Second Brain · envoi non confirmé. Vérifie la destination avant tout nouvel essai.')
      return true
    }
    const s=active(p,'read')
    if(action==='sbPrepareSearch'){
      reset()
      s.results.clear()
      ensure(line(d.query,120),'Second Brain · précise un terme de recherche (120 caractères maximum).')
      safeText(d.query)
      const query=d.query.trim()
      return prepare(s,'search',{query},{query})
    }
    if(action==='sbSearch'){
      const item=take(s,d,'search')
      await identity(s)
      ensure(matches(latest()) && clock()<item.until,changed)
      const data=await call(s,'oscar_search',{query:item.query})
      ensure(keys(data,'results') && Array.isArray(data.results) && data.results.length<=10)
      const records=new Map()
      for(const row of data.results){
        ensure(keys(row,'id title') && line(row.id,128) && line(row.title,100) && !records.has(row.id))
        records.set(row.id,structuredClone(row))
      }
      s.results=records
      return structuredClone(data.results)
    }
    if(action==='sbPrepareLookup'){
      reset()
      ensure(Array.isArray(d.ids) && d.ids.length>=1 && d.ids.length<=3 && new Set(d.ids).size===d.ids.length,
        'Second Brain · choisis de 1 à 3 souvenirs.')
      const records=d.ids.map(id=>s.results.get(id))
      ensure(records.every(Boolean),changed)
      return prepare(s,'lookup',{records},{records})
    }
    if(action==='sbPrepareRead'){
      const item=take(s,d,'lookup'), {records}=item
      const mission=binding(p,d.options)
      const memories=await read(s,p,records,item.until)
      ensure(clock()<item.until && same(binding(latest(),mission),mission),changed)
      const {brief,team,notes,files,budget,approvePlan}=mission
      return prepare(s,'read',{records,mission,memories},{memories,brief,team,notes,files,budget,approvePlan})
    }
    if(action==='sbSimulate'){
      ensure(s.mode==='demo',denied)
      const item=take(s,d,'read')
      ensure(same(binding(p,item.mission),item.mission),changed)
      return true
    }
    throw Error(denied)
  }
  async function exclusive(fn){
    ensure(!busy,'Second Brain · opération en cours.')
    busy=true
    try{return await fn()}finally{busy=false}
  }
  return {
    disconnect,
    async handle(action,d,p,latest){
      if(action==='sbStatus')return status(p)
      if(action==='sbDisconnect'){
        if(matches(p) || connecting)disconnect()
        return status(p)
      }
      if(action==='sbDiscard'){
        if(matches(p) && pending && pending.ref===d.ref)reset()
        return true
      }
      return exclusive(()=>perform(action,d,p,latest))
    },
    async forMission(p,confirmation,latest,options){
      return exclusive(async()=>{
        const s=active(p,'read')
        ensure(s.mode==='read' && !p.demo,denied)
        const item=take(s,confirmation,'read')
        ensure(same(binding(p,options),item.mission),changed)
        const current=await read(s,p,item.records,item.until)
        ensure(session===s && clock()<item.until && same(binding(latest(),options),item.mission) &&
          same(current,item.memories),changed)
        return current
      })
    }
  }
}
