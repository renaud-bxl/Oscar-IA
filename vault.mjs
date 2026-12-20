import fs from 'node:fs'
import path from 'node:path'

// The vault is a standalone local snapshot. Only the links created in this
// module are active Markdown. User text and AI output are untrusted data.
const clean = value => String(value ?? '').normalize('NFC')
  .replace(/\r\n?/g, '\n')
  .replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu, ' ')
const inline = value => clean(value).replace(/\s+/gu, ' ').trim()
// Numeric character references preserve punctuation in the rendered text,
// without allowing tags, images, embeds, commands, YAML or code fences.
const entity = c => '&#' + c.codePointAt(0) + ';'
const text = value => inline(value).replace(/[&<>\[\]!`*_~|^#\\$:%{}@]/gu,entity)
  .replace(/^[=+\-]/u,entity).replace(/^(\d+)([.)]) /u,(_,n,c)=>n+entity(c)+' ')
const slug = value => Array.from(inline(value).replace(/[^\p{L}\p{M}\p{N} -]/gu,' ')
  .replace(/\s+/gu,' ').trim()).slice(0,40).join('').trim()
const key = value => inline(value).toLowerCase()
const link = name => '[[' + name + ']]'
const number = i => String(i+1).padStart(3,'0')
const list = a => Array.isArray(a) ? a : []
const lines = a => a.map(item=>'- '+item).join('\n')

// Preserve only known, unambiguous in-project note references. Even a source
// embed becomes a normal text link. Unknown and external references stay inert.
function body(value, references) {
  return clean(value).split('\n').map(line => {
    let output='', cursor=0
    for(const match of line.matchAll(/\[\[([^\[\]\n]{1,100})\]\]/gu)){
      const target=references.get(key(match[1]))
      if(!target) continue
      const part=line.slice(cursor,match.index)
      output+=text(part)+(part.endsWith(' ')?' ':'')+link(target)
      cursor=match.index+match[0].length
      if(line[cursor]===' ')output+=' '
    }
    return output+text(line.slice(cursor))
  }).join('  \n')
}

// Extract recorded verdicts only. Never infer that a particular file came
// from a task: the session schema records approved files at mission level.
function decisions(session, task, L) {
  const samples=[
    ['Validation de « '+task.title+' ». ',L('Validation','Approval','Goedkeuring')],
    ['Correction demandée pour « '+task.title+' ». ',L('Correction demandée','Changes requested','Aanpassing gevraagd')],
    ['« '+task.title+' » reste à vérifier. ',L('À vérifier','Needs review','Te controleren')]
  ]
  const events=[]
  for(const event of list(session.events)) {
    if(event?.type!=='task'||typeof event.message!=='string') continue
    if(event.agent!==task.reviewer&&event.agent!=='oscar-system')continue
    for(const [prefix,label] of samples)if(event.message.startsWith(prefix)){
      const by=event.agent==='oscar-system'?'Oscar IA':label
      events.push('**'+by+'** — '+text(event.message.slice(prefix.length)))
      break
    }
  }
  return events
}

export function exportVault(project, lang='fr') {
  const L=(fr,en,nl)=>lang==='en'?en:lang==='nl'?nl:fr
  const root=project.root
  const invalid=L('Dossier d’export non valide.','Invalid export folder.','Ongeldige exportmap.')
  function directory(dir, expected) {
    if(!path.isAbsolute(dir)||fs.realpathSync(dir)!==dir)throw Error(invalid)
    const stat=fs.lstatSync(dir)
    if(!stat.isDirectory()||expected&&(expected.dev!==stat.dev||expected.ino!==stat.ino))throw Error(invalid)
    return stat
  }
  const original=directory(root)
  const home='00 - '+L('Accueil','Home','Start')
  const brief='01 - '+L('Description du projet','Project brief','Projectbeschrijving')
  const privateLabel=L('Privée','Private','Privé')
  const sharedLabel=L('Partagée','Shared','Gedeeld')
  const notes=list(project.notes).map((n,i)=>({
    source:n,
    name:'N'+number(i)+' - '+(slug(n.title)||L('Note','Note','Notitie')),
    visibility:n.shared?sharedLabel:privateLabel
  }))
  const refs=new Map()
  for(const n of notes){
    const title=key(n.source.title)
    refs.set(title,refs.has(title)?null:n.name)
  }
  const pages=new Map()
  function page(name,sections) {
    pages.set(name,sections.filter(Boolean).join('\n\n')+'\n')
  }
  const intro=['# '+text(project.name),'Oscar IA · '+L('Copie locale','Local snapshot','Lokale kopie'),
    L('Cette copie inclut les notes privées. Vérifie son contenu avant de la partager.',
      'This copy includes private notes. Review its contents before sharing.',
      'Deze kopie bevat ook privénotities. Controleer de inhoud voor je ze deelt.'),
    link(brief)]
  page(brief,['# '+brief.slice(5),link(home),body(project.brief,refs)])
  if(notes.length){
    intro.push('## '+L('Notes','Notes','Notities'), lines(notes.map(n=>link(n.name)+' · '+n.visibility)))
    for(const n of notes)page(n.name,['# '+text(n.source.title),
      link(home)+' · '+n.visibility,body(n.source.body,refs)])
  }
  const statuses={
    approved:L('Validé','Approved','Goedgekeurd'),
    blocked:L('À revoir','Needs review','Te herzien'),
    error:L('Erreur','Error','Fout'),
    interrupted:L('Interrompu','Interrupted','Onderbroken'),
    stopped:L('Arrêté','Stopped','Gestopt'),
    running:L('En cours','Running','Bezig'),
    pending:L('En attente','Pending','In afwachting'),
    review:L('En contrôle','In review','In controle'),
    revision:L('À corriger','Changes requested','Aanpassen'),
    working:L('Production','In progress','In uitvoering')
  }
  const status=s=>Object.hasOwn(statuses,s)?statuses[s]:L('Inconnu','Unknown','Onbekend')
  const missions=list(project.sessions)
  const links=[]
  const mission=L('Mission','Mission','Opdracht')
  const reviewLabel=L('Contrôle','Review','Controle')
  const filesLabel=L('Livrables validés','Approved deliverables','Goedgekeurde bestanden')
  for(const [index,s] of missions.entries()){
    const n=number(missions.length-index-1)
    const name=mission+' '+n
    const tasks=list(s.tasks)
    const reviewers=[]
    const actor=id=>{
      const a=list(s.team).find(x=>x.id===id)
      return text(a?.name||id)+(a?.model?' · '+text(a.model):'')
    }
    const timestamp=text(String(s.date||'').slice(0,10))
    links.push([link(name),timestamp,status(s.status)].filter(Boolean).join(' · '))
    const overview=['# '+name,link(home)+' · '+link(brief),[timestamp,status(s.status)].filter(Boolean).join(' · ')]
    if(s.singleModel)overview.push(L('Le même modèle a assuré la production et le contrôle.',
      'The same model performed the work and the review.',
      'Hetzelfde model voerde het werk en de controle uit.'))
    for(const [j,t] of tasks.entries()){
      const review=reviewLabel+' '+n+'-'+number(j)+' - '+(slug(t.title)||L('Tâche','Task','Taak'))
      reviewers.push(link(review)+' · '+status(t.status))
      const feedback=decisions(s,t,L)
      page(review,['# '+text(t.title),link(home)+' · '+link(name),
        '**'+status(t.status)+'**',
        lines([L('Production','Author','Uitvoering')+' — '+actor(t.author),reviewLabel+' — '+actor(t.reviewer)]),
        feedback.length?lines(feedback):L('Aucun commentaire de contrôle enregistré.',
          'No review comments recorded.','Geen opmerkingen van de controle opgeslagen.')])
    }
    if(reviewers.length)overview.push('## '+L('Décisions de contrôle','Review decisions','Controlebeslissingen'),lines(reviewers))
    // A blocked mission may contain approved partial work. The workflow only
    // publishes its reviewed files, including earlier approved versions.
    const files=['approved','blocked'].includes(s.status)?list(s.files):[]
    if(files.length){
      const summary=filesLabel+' '+n
      const fileList=files.map(f=>{
        const contents=typeof f.content==='string'?f.content:''
        const count=contents?contents.split(/\r\n?|\n/).length-Number(/[\r\n]$/.test(contents)):0
        return text(f.path)+' · '+Buffer.byteLength(contents)+' '+L('octets','bytes','bytes')+
          ' · '+L('lignes','lines','regels')+' '+count
      })
      page(summary,['# '+filesLabel,link(home)+' · '+link(name),
        L('Inventaire des fichiers approuvés. Le contenu des fichiers reste dans le projet.',
          'List of approved files. Their contents remain in the project.',
          'Overzicht van goedgekeurde bestanden. De inhoud blijft in het project.'),
        lines(fileList)])
      overview.push(link(summary))
    }
    page(name,overview)
  }
  if(links.length)intro.push('## '+L('Missions','Missions','Opdrachten'),lines(links))
  page(home,intro)

  directory(root,original)
  const destination=fs.mkdtempSync(path.join(root,'Oscar-Memoire-'))
  const identity=directory(destination)
  const flags=fs.constants.O_WRONLY|fs.constants.O_EXCL|fs.constants.O_CREAT|(fs.constants.O_NOFOLLOW||0)
  for(const [name,contents] of pages){
    directory(root,original)
    directory(destination,identity)
    const file=path.join(destination,name+'.md')
    if(path.dirname(file)!==destination)throw Error(invalid)
    fs.writeFileSync(file,contents,{flag:flags,mode:0o600})
  }
  return destination
}
