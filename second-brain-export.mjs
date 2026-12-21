// Explicit projection of the Oscar model, never a project dump. The demo host
// supplies a fixed example. These checks complement the mandatory human preview.
export const groups=Object.freeze(['project','team','notes','private','missions','decisions','creations'])
const unsafe=[
  /[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/u,
  /-----BEGIN [^-]*(?:PRIVATE KEY|CREDENTIALS)-----|\b(?:Bearer|Basic)\s+\S+/i,
  /\b(?:sb_|sk-|gh[pousr]_|github_pat_|AKIA|ASIA[A-Z0-9]{12}|xox[baprs]-|gmk_(?:live|test)_|hf_|AIza|ya29\.|eyJ[\w-]+\.)\S+/i,
  /\b[\w-]*(?:api[ _-]?key|passw(?:or)?d|token|secret|authorization|cookie|credential|x-oscar|private[_-]?key|mot de passe)["']?\s*[:=]\s*\S+/i,
  /\b(?:(?:OPENAI|ANTHROPIC|GEMINI|MISTRAL|DEEPSEEK|MODEL|GSK)_API_KEY|LM_API_TOKEN|OSCAR_LLAMATOKEN|X-OSCAR)\b/i,
  /[a-z][a-z0-9+.-]*:\/\/[^\s/?#]*@|[?&#;](?:[\w.-]*(?:key|token|secret|sign(?:ature)?|credential|password)|auth|code|sig|state|session(?:[_-]?id)?|jwt|access|ticket)\s*=/i,
  /\b(?:file:|localhost[:/]|127\.0\.0\.1[:/])|\.oscar-ia(?:[\\/]|$)|(?:~|\$(?:HOME|\{HOME\})|%USERPROFILE%)[\\/]|[a-z]:[\\/](?!\/)|\\\\[^\\\s]+\\/i,
  /\/(?:Users|home|root|tmp|private|var|Volumes|mnt|media|etc|opt|usr|Applications|Library|workspace|Documents|Downloads|Desktop)\//i,
  /[a-z0-9]{32,}|[a-z0-9+/_-]{40,}|(?:^|[^\w-])(?=[\w-]*\d)[\w-]{32,}/i
]
export function cleanText(s){
  if(typeof s!=='string'||!s.trim()||!s.isWellFormed())return false
  // Inspect URL-escaped forms too, without following a link or changing the
  // approved text. Reject further nesting instead of ignoring opaque values.
  let value=s.normalize('NFKC').replaceAll('&amp;','&')
  for(let depth=0;depth<=2;depth++){
    if(unsafe.some(rule=>rule.test(value)))return false
    const decoded=value.replace(/%([0-7][0-9a-f])/gi,(_,hex)=>String.fromCharCode(parseInt(hex,16)))
    if(decoded===value)return true
    value=decoded
  }
  return false
}

function check(ok){
  if(!ok)throw Error('Lot bloqué. Texte sensible, invalide ou trop long.')
}
// Only read selected, own data properties. Never stringify a source object,
// invoke a getter or coerce a hidden field into a string.
function field(item,key){
  check(item && typeof item==='object' && [Object.prototype,null].includes(Object.getPrototypeOf(item)))
  const prop=Object.getOwnPropertyDescriptor(item,key)
  if(!prop)return undefined
  check(prop.enumerable && Object.hasOwn(prop,'value'))
  return prop.value
}
function* rows(item,key){
  const values=field(item,key)
  check(Array.isArray(values))
  for(let i=0;i<values.length;i++){
    const prop=Object.getOwnPropertyDescriptor(values,i)
    check(prop?.enumerable && Object.hasOwn(prop,'value'))
    yield prop.value
  }
}
function text(value,max=4000,line=false){
  check(typeof value==='string' && value.length<=max && cleanText(value) &&
    (!line || !/[\r\n\t\u2028\u2029]/.test(value)))
  return value
}
function participant(value){
  check(/^[a-z0-9_-]+$/i.test(text(value,40,true)))
  return value
}
function filename(value){
  // Match Oscar's relative deliverable paths, including Windows separators.
  check(typeof value==='string' && value.length<=180)
  const parts=value.split(/[\\/]/)
  for(const part of parts)check(/^[a-z0-9_-][a-z0-9_.-]*$/i.test(part) &&
    !part.endsWith('.') && !/^(?:con|prn|aux|nul|com\d|lpt\d)(?:\.|$)/i.test(part))
  const name=parts.at(-1)
  check(!/^(?:credentials?|secrets?|id_rsa|id_ed25519)(?:\.|$)|\.(?:log|pem|key|p12|pfx|env|sqlite|db)$/i.test(name))
  return name
}
function decision(task,session){
  const title=text(field(task,'title'),100,true)
  const author=participant(field(task,'author')),reviewer=participant(field(task,'reviewer'))
  const status=field(task,'status')
  check(author!==reviewer && ![author,reviewer].includes('oscar-system') && ['approved','blocked'].includes(status))
  const body=[author+' → '+reviewer,status]
  // workflow.mjs stores decisions in task events. A system error or the
  // author's own summary is not a review. Never copy a complete event record.
  const prefixes=['Validation de « '+title+' ». ','Correction demandée pour « '+title+' ». ',
    '« '+title+' » reste à vérifier. ']
  for(const event of rows(session,'events')){
    if(field(event,'type')!=='task'||field(event,'agent')!==reviewer)continue
    const message=field(event,'message')
    check(typeof message==='string')
    const prefix=prefixes.find(p=>message.startsWith(p))
    if(!prefix)continue
    const feedback=text(message.slice(prefix.length),1200,true)
    if(feedback.startsWith('Contrôle non concluant. '))continue // Oscar diagnostic, not reviewer feedback
    check(body.length<5)
    body.push(prefix+feedback)
  }
  return {title,body:body.join('\n')}
}

export function projectEntries(project,selection){
  if(!Array.isArray(selection)||!selection.length||selection.length>groups.length||
    new Set(selection).size!==selection.length||!Array.from(selection).every(g=>groups.includes(g)))
    throw Error('Choisis au moins une catégorie.')
  const entries=[],selected=new Set(selection)
  function add(group,title,body){
    check(entries.length<30)
    text(title,100,true)
    text(body)
    check(cleanText(title+'\n'+body))
    entries.push({group,title,body})
  }
  if(selected.has('project'))add('project',field(project,'name'),field(project,'brief'))
  if(selected.has('team'))for(const a of rows(project,'team')){
    const name=field(a,'name'),mode=field(a,'mode')
    check(['demo','api','account','cli','local','relay'].includes(mode))
    add('team',name===undefined?participant(field(a,'id')):name,text(field(a,'model'),180,true)+' · '+mode)
  }
  if(selected.has('notes')||selected.has('private'))for(const n of rows(project,'notes')){
    const group=field(n,'shared')===true?'notes':'private'
    if(selected.has(group))add(group,field(n,'title'),field(n,'body'))
  }
  if(['missions','decisions','creations'].some(g=>selected.has(g)))for(const s of rows(project,'sessions')){
    const status=field(s,'status')
    if(['running','stopped','error','interrupted'].includes(status))continue
    check(['approved','blocked'].includes(status))
    if(selected.has('missions')){
      const date=text(field(s,'date'),24,true)
      check(/^\d{4}-\d\d-\d\d(?:T\d\d:\d\d:\d\d\.\d{3}Z)?$/.test(date) &&
        Number.isFinite(Date.parse(date)) && new Date(date).toISOString().startsWith(date))
      add('missions','Mission · '+date,[text(field(s,'brief')),status,text(field(s,'summary'))].join('\n'))
    }
    if(selected.has('decisions'))for(const task of rows(s,'tasks')){
      const {title,body}=decision(task,s)
      add('decisions',title,body)
    }
    // Only embedded text, never external files or session output directories.
    if(status==='approved' && selected.has('creations'))for(const f of rows(s,'files'))
      add('creations',filename(field(f,'path')),field(f,'content'))
  }
  if(!entries.length)throw Error('Aucun élément dans la sélection.')
  return entries
}
