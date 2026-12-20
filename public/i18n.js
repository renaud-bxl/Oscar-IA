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
 'Client non disponible.':['Client unavailable.','Client niet beschikbaar.'],
 'Connexion non terminée. Réessaie ou consulte le guide du fournisseur.':['Sign-in did not finish. Try again or check the provider’s guide.','Aanmelding niet voltooid. Probeer opnieuw of raadpleeg de handleiding.'],
 'DeepSeek · connecte ton compte à DeepSeek Harness puis relance le test dans Oscar.':['DeepSeek · Sign in to DeepSeek Harness and test again in Oscar.','DeepSeek · Meld je aan bij DeepSeek Harness en test opnieuw in Oscar.'],
 'DeepSeek · vérifie la connexion et le profil headless de DeepSeek Harness.':['DeepSeek · Check the DeepSeek Harness sign-in and headless profile.','DeepSeek · Controleer je aanmelding en het headless-profiel van DeepSeek Harness.'],
 'Gemini · vérifie la connexion à Antigravity, le modèle et la version du client agy.':['Gemini · Check the Antigravity sign-in, model and agy version.','Gemini · Controleer je Antigravity-aanmelding, model en agy-versie.'],
 'Gemini · Antigravity ne peut pas ouvrir son port local. Vérifie les restrictions réseau de cet environnement.':['Gemini · Antigravity could not open a local port. Check network restrictions.','Gemini · Antigravity kan geen lokale poort openen. Controleer de netwerkbeperkingen.'],
 'Gemini · connecte ton compte Google à Antigravity, puis relance le test dans Oscar.':['Gemini · Sign in to Antigravity with Google and test again in Oscar.','Gemini · Meld je bij Antigravity aan met Google en test opnieuw in Oscar.'],
 'Gemini · limite de requêtes atteinte. Réessaie plus tard.':['Gemini · Request limit reached. Try again later.','Gemini · Aanvraaglimiet bereikt. Probeer het later opnieuw.'],
 'Gemini · mets à jour le client Antigravity pour utiliser le mode sans outils.':['Gemini · Update Antigravity to run without tools.','Gemini · Werk Antigravity bij om zonder tools te werken.'],
 'Gemini · Antigravity n’a pas renvoyé de réponse finale. Vérifie sa version et sa connexion.':['Gemini · Antigravity did not return a final answer. Check its version and sign-in.','Gemini · Antigravity gaf geen definitief antwoord. Controleer de versie en aanmelding.'],
 'Vibe ACP · connecte ton compte Mistral dans Vibe Code, puis relance le test dans Oscar.':['Vibe ACP · Sign in to Vibe Code with your Mistral account, then test again in Oscar.','Vibe ACP · Meld je in Vibe Code aan met je Mistral-account en test opnieuw in Oscar.'],
 'Claude Code · vérifie ton compte et utilise la version 2.1.248 ou ultérieure.':['Claude Code · Check sign-in and use version 2.1.248 or later.','Claude Code · Controleer de aanmelding en gebruik versie 2.1.248 of hoger.'],
 'Installation de Vibe ACP impossible. Vérifie le réseau et le guide de connexion.':['Could not install Vibe ACP. Check your network and the connection guide.','Installatie van Vibe ACP mislukt. Controleer je netwerk en de verbindingshulp.'],
 'Installation indisponible.':['Installation unavailable.','Installatie niet beschikbaar.'],
 'Catalogue IA':['Model library','Modelcatalogus'],
 'Limite de requêtes atteinte. Mission arrêtée.':['Request limit reached. Mission stopped.','Aanvraaglimiet bereikt. Opdracht gestopt.'],
 'App · manuel':['App · manual','App · handmatig'],
 'Sélectionne 2 à 6 IA distinctes. La première du tableau prépare le plan. Chaque tâche est relue par une autre IA.':['Select 2–6 AI services. The first plans, a different AI reviews each task.','Kies 2 tot 6 AI-diensten. De eerste plant, een andere AI controleert elke taak.']
})
patterns.push([/^(.+) · connexion non vérifiée\. Vérifie le compte et la version du client, puis relance le test dans Oscar\.$/, '$1 · Check your account and client version, then test again in Oscar.', '$1 · Controleer je account en clientversie en test opnieuw in Oscar.'])
