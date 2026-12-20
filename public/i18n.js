'use strict'
let language=['fr','en','nl'].includes(navigator.language.slice(0,2))?navigator.language.slice(0,2):'fr'
function L(fr,en,nl){return language==='en'?en:language==='nl'?nl:fr}
function locale(){return L('fr-BE','en-GB','nl-BE')}
const dictionary=Object.assign(Object.create(null),window.uiWords,window.extraWords,window.logWords)
const patterns=[...window.uiPatterns||[],...window.extraPatterns||[],...window.logPatterns||[]]
function tr(text){
  if(language==='fr'||typeof text!=='string'||!text.trim()||text.length>2200)return text
  const i=language==='en'?0:1, k=text.trim()
  let out=dictionary[k]?.[i]
  if(!out)for(const rule of patterns){
    if(rule[0].test(k)){out=k.replace(rule[0],rule[1+i]);break}
  }
  if(!out&&k.includes('\n'))out=k.split('\n').map(tr).join('\n')
  return out?text.replace(k,()=>out):text
}
function translateTree(root){
  if(language==='fr')return
  const parent=root.nodeType===3?root.parentElement:root
  if(!parent||parent.closest('pre,script,textarea,style,[translate=no],.projectName,.path,.pi-point'))return
  if(root.nodeType===3){
    const text=tr(root.data)
    if(text!==root.data)root.data=text
    return
  }
  if(root.nodeType!==1)return
  for(const key of ['aria-label','placeholder','title']){
    if(root.hasAttribute(key))root.setAttribute(key,tr(root.getAttribute(key)))
  }
  for(const child of root.childNodes)translateTree(child)
}
new MutationObserver(records=>{
  for(const rec of records)for(const n of rec.addedNodes)if(n.isConnected)translateTree(n)
}).observe(document.body,{subtree:true,childList:true})

Object.assign(dictionary,{
 'Catalogue IA':['Model library','Modelcatalogus'],
 'Limite de requêtes atteinte. Mission arrêtée.':['Request limit reached. Mission stopped.','Aanvraaglimiet bereikt. Opdracht gestopt.'],
 'App · manuel':['App · manual','App · handmatig'],
 'Sélectionne 2 à 6 IA distinctes. La première du tableau prépare le plan. Chaque tâche est relue par une autre IA.':['Select 2–6 AI services. The first plans, a different AI reviews each task.','Kies 2 tot 6 AI-diensten. De eerste plant, een andere AI controleert elke taak.']
})
