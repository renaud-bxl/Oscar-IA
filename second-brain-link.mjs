import {randomUUID} from 'node:crypto'
import {publishedResource} from './second-brain-policy.mjs'
import {discoverAppOAuth} from './second-brain-discovery.mjs'
import {inspectAppMcp} from './second-brain-inventory.mjs'

// Separate from project data and the brain-key demo. No OAuth URL, token,
// scope, tool call or arbitrary link from a renderer is accepted.
export const linkActions=new Set(['oauthStatus','oauthDiscover','oauthAuthorize','oauthCancel','oauthDisconnect'])
const check=ok=>{if(!ok)throw Error('Second Brain · accord absent, périmé ou invalide.')}
const exactly=(d,...fields)=>check(d&&Object.getPrototypeOf(d)===Object.prototype&&
  Object.keys(d).length===fields.length&&fields.every(key=>Object.hasOwn(d,key)))

export function appLink({enabled=false,openBrowser,clock=Date.now,discover=discoverAppOAuth,inspect=inspectAppMcp}={}){
  let pending,active
  const endpoint=publishedResource
  function cancel(){
    const attempt=pending
    pending=undefined
    if(attempt){clearTimeout(attempt.timer);attempt.abort.abort()}
  }
  function close(){
    cancel()
    if(active){
      clearTimeout(active.timer)
      active.close()
      active=undefined
    }
  }
  function status(){
    if(pending?.ref&&pending.until<=clock())cancel()
    if(active&&active.view.expiresAt<=clock())close()
    return {enabled,endpoint,active:active?structuredClone(active.view):null}
  }
  async function handle(action,d={}){
    if(action==='oauthStatus'){exactly(d);return status()}
    if(action==='oauthCancel'){exactly(d);cancel();return status()}
    if(action==='oauthDisconnect'){exactly(d,'confirmed');check(d.confirmed===true);close();return status()}
    check(enabled&&typeof openBrowser==='function'&&!status().active&&d?.confirmed===true)
    if(action==='oauthDiscover'){
      exactly(d,'confirmed')
      check(!pending)
      const attempt={abort:new AbortController()}
      pending=attempt
      try{
        const proposal=await discover(endpoint,{signal:attempt.abort.signal})
        check(pending===attempt)
        const {issuer,scopes,source}=proposal,ref=randomUUID()
        Object.assign(attempt,{proposal,ref,until:clock()+300000,timer:setTimeout(cancel,300000).unref()})
        return {ref,issuer,scopes:[...scopes],source,endpoint}
      }catch{
        if(pending===attempt)cancel()
        throw Error('Découverte OAuth impossible ou incompatible. Aucune inscription lancée.')
      }
    }
    exactly(d,'confirmed','ref')
    const attempt=pending
    check(action==='oauthAuthorize'&&attempt?.ref&&attempt.ref===d.ref&&clock()<attempt.until)
    attempt.ref=undefined
    clearTimeout(attempt.timer)
    const {proposal,abort:{signal}}=attempt
    let auth
    try{
      auth=await proposal.authorize({openBrowser,signal})
      signal.throwIfAborted()
      const result=await inspect(endpoint,auth,{signal})
      signal.throwIfAborted()
      const {issuer,scopes}=proposal,{granted,expiresAt}=auth
      const ms=expiresAt-clock()
      check(ms>0&&ms<=3600000&&pending===attempt)
      pending=undefined
      active={view:{issuer,scopes,granted,expiresAt,version:result.version,tools:result.tools},
        close:result.close,timer:setTimeout(close,ms).unref()}
      return status()
    }catch{
      if(pending===attempt)cancel()
      auth?.close()
      throw Error(auth?'Inventaire MCP indisponible. Session locale fermée. Vérifiez vos autorisations auprès du service.':
        'Autorisation annulée, expirée ou incompatible. Vérifiez vos autorisations auprès du service.')
    }
  }
  return {handle,close}
}
