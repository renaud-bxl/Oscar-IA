import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {exportVault} from '../vault.mjs'

function project(t){
  const root=fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(),'oscar-vault-')))
  t.after(()=>fs.rmSync(root,{recursive:true,force:true}))
  return {root,name:'Un projet',brief:'Objectif du jour. Voir [[Contact]].',
    notes:[
      {title:'Contact',body:'Appeler Louise. Voir [[Design]].',shared:false},
      {title:'Design',body:'Page pour [[contact]].',shared:true}],
    sessions:[{status:'approved',date:'2026-01-03T11:11:11Z',
      tasks:[{title:'La page',author:'a',reviewer:'r',status:'approved'}],
      team:[{id:'a',name:'Alpha'},{id:'r',name:'Gamma'}],
      events:[
        {type:'log',agent:'r',message:'Message hors décision.'},
        {type:'task',agent:'r',message:'Correction demandée pour « La page ». Corriger les couleurs.'},
        {type:'task',agent:'r',message:'Validation de « La page ». Bon contraste.'}],
      files:[{path:'web/index.html',content:'<script>alert(SECRET)</script>\r\n'}]}]}
}
function read(dir){
  return Object.fromEntries(fs.readdirSync(dir).map(name=>[name,fs.readFileSync(path.join(dir,name),'utf8')]))
}
test('Exports linked project, private and shared notes, reviewer feedback and safe file summary',t=>{
  const p=project(t), before=structuredClone(p)
  const destination=exportVault(p)
  assert(path.isAbsolute(destination))
  assert.equal(path.dirname(destination),p.root)
  const pages=read(destination)
  assert.match(pages['00 - Accueil.md'],/\[\[N001 - Contact\]\] · Privée/)
  assert.match(pages['01 - Description du projet.md'],/Objectif du jour\. Voir \[\[N001 - Contact\]\]/)
  assert.match(pages['N001 - Contact.md'],/Appeler Louise\. Voir \[\[N002 - Design\]\]/)
  assert.match(pages['N002 - Design.md'],/Partagée[\s\S]*\[\[N001 - Contact\]\]/)
  const review=pages['Contrôle 001-001 - La page.md']
  assert.match(review,/Alpha[\s\S]*Gamma[\s\S]*Corriger les couleurs\.[\s\S]*Bon contraste\./)
  assert.match(pages['Livrables validés 001.md'],/web\/index.html · \d+ octets · lignes 1/)
  assert.doesNotMatch(Object.values(pages).join('\n'),/SECRET|<script>|Message hors décision/)
  for(const body of Object.values(pages)){
    for(const [,name] of body.matchAll(/\[\[([^\]]+)\]\]/gu))assert.ok(Object.hasOwn(pages,name+'.md'),name)
  }
  assert.deepEqual(p,before)
  const second=exportVault(p)
  assert.notEqual(destination,second)
  assert.deepEqual(read(destination),pages)
  assert.deepEqual(read(second),pages)
})

test('All language variants preserve user text and link to local reviews',t=>{
  const p=project(t)
  for(const [lang,home,review,approved] of [
    ['en','Home','Review','Approved'],['nl','Start','Controle','Goedgekeurd'],['xx','Accueil','Contrôle','Validé']
  ]){
    const files=read(exportVault(p,lang))
    assert.ok(files['00 - '+home+'.md'])
    assert.ok(files[review+' 001-001 - La page.md'].includes(approved))
    assert.match(files['N001 - Contact.md'],/Appeler Louise/)
  }
})
test('Sanitises names, deactivates Markdown embeds and prevents traversal',t=>{
  const p=project(t)
  p.name='<iframe src="http://bad.invalid">'
  p.brief='![[Contact]] and [[../unresolved]] and ![pic](https://bad.invalid) and <script>\n\x60\x60\x60dataviewjs'
  p.notes.push(
    {title:'../../CON',body:'[[Contact]]'},
    {title:'//CON',body:'![[file:bad]]'},
    {title:'x'.repeat(100)+'\u202e',body:'---\ncssclasses: hidden\n---\n[[obsidian://open]]'},
    {title:'🦊',body:'<img src=x>'})
  const dest=exportVault(p)
  const files=read(dest)
  assert.equal(Object.keys(files).length,11)
  for(const [file,body] of Object.entries(files)){
    assert.match(file,/^[\p{L}\p{M}\p{N} -]+\.md$/u)
    assert.doesNotMatch(body,/!\[|\[\[\.\.|\[\[obsidian|https?:|<|>|\x60|\u202e/)
  }
  assert.deepEqual(fs.readdirSync(p.root),[path.basename(dest)])
})
test('Refuses a symlinked root and leaves existing files untouched',t=>{
  const p=project(t)
  const target=path.join(p.root,'real')
  const symlink=path.join(p.root,'link')
  fs.mkdirSync(target)
  fs.symlinkSync(target,symlink,'junction')
  assert.throws(()=>exportVault({...p,root:symlink}),/Dossier/)
  const old=path.join(p.root,'00 - Accueil.md')
  fs.writeFileSync(old,'untouched')
  exportVault(p)
  assert.equal(fs.readFileSync(old,'utf8'),'untouched')
  assert.deepEqual(fs.readdirSync(target),[])
})
test('Empty snapshots work and failed sessions do not expose draft files',t=>{
  const p=project(t)
  const pages=read(exportVault({...p,notes:[],sessions:[]}))
  assert.equal(Object.keys(pages).length,2)
  p.sessions[0].status='error'
  p.sessions[0].tasks[0].status='blocked'
  p.sessions[0].events=[]
  const result=read(exportVault(p))
  assert.match(result['Contrôle 001-001 - La page.md'],/À revoir/)
  assert.doesNotMatch(Object.values(result).join('\n'),/web\/index.html/)
})
