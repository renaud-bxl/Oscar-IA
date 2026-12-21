// macOS only. Native WebKit, temporary storage, synthetic RPC. No user login.
import AppKit
import WebKit

@main @MainActor final class ScreenCheck: NSObject, WKNavigationDelegate {
    private var web: WKWebView!
    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let test = ScreenCheck()
        test.start()
        DispatchQueue.main.asyncAfter(deadline: .now()+25) { print("WebKit timeout"); exit(2) }
        withExtendedLifetime(test) { app.run() }
    }

    private func start() {
        let root = URL(fileURLWithPath:CommandLine.arguments[1]).appendingPathComponent("Contents/Resources/public")
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let fixtures = """
        window.errors = []
        window.fetch=()=>Promise.reject(Error('Offline'))
        window.addEventListener('error', () => window.errors.push('script'))
        window.oscarNative = async (action, data={}) => {
          switch(action) {
          case 'keyStatus':return {enabled:false,ids:[]}
          case 'init':return {projects:[],settings:{lang:'fr',done:true,defaults:[]},base:'/tmp'}
          case 'providers':return ['muse','genspark'].map(id=>({id,name:id,keyEnv:'TEST',modes:[{id:'api',name:'API',ready:false,models:[],defaultModel:'',detail:'Fictif'}]}))
          case 'hardware':return {models:[],cpu:'Fictif',ram:16}
          case 'sbExample':return {id:'sb-example',name:'Demo',demo:true,team:[],notes:[]}
          case 'sbStatus':return {mode:'off',personal:true,homeOnly:true}
          case 'sbConnect':if(data.mode==='both'&&data.confirmed===true&&data.credential==='os_'+'0'.repeat(48))
            return {mode:'both',personal:true,homeOnly:true,read:true,write:true,rights:{read:true,write:true}}
            throw Error('Fixture only')
          case 'sbDiagnose':if(data.confirmed===true&&data.credential==='os_'+'0'.repeat(48))
            return {httpStatus:200,checkedAt:1800000000000,wire:{can_read:false,can_write:false},decoded:{read:false,write:false}}
            throw Error('Fixture only')
          case 'sbCheckReadOnly':if(data.confirmed===true&&data.credential==='os_'+'0'.repeat(48))
            return {accepted:true,read:true,write:false}
            throw Error('Fixture only')
          case 'sbDisconnect':return {mode:'off',personal:true,homeOnly:true}
          case 'cliCheck':return {platform:'darwin',gencode:{found:false},embedded:{found:true,signature:'failed'},muse:{found:false},manusApp:true}
          case 'manusApi':if(data.op==='status')return {ok:true,connected:false,tracking:false}
          }
          window.errors.push('rpc')
          throw Error('Forbidden RPC')
        }
        """
        config.userContentController.addUserScript(WKUserScript(source:fixtures,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        web = WKWebView(frame:NSRect(x:0,y:0,width:980,height:650),configuration:config)
        web.navigationDelegate=self
        web.loadFileURL(root.appendingPathComponent("index.html"),allowingReadAccessTo:root)
    }
    func webView(_ view:WKWebView,didFinish navigation:WKNavigation!) {
        let checks = """
        const el=s=>document.querySelector(s)
        const delay=()=>new Promise(resolve=>setTimeout(resolve,80))
        const tap=async s=>{if(!el(s))throw Error('Missing '+s);el(s).click();await delay()}
        const ensure=(ok,s)=>{if(!ok)throw Error(s)}
        const layout=()=>ensure(el('#modal').scrollWidth<=el('#modal').clientWidth+2,'horizontal overflow')
        await delay()
        ensure(el('#side [data-val=store] + [data-do=sbLandingKey] svg path')?.getAttribute('d')?.length>20,'dedicated icon and position')
        await tap('#side [data-do=sbLandingKey]')
        ensure(el('.sbPromo .sbPricing')?.textContent.includes('payant'),'pricing')
        ensure(el('.sbPromo [data-do=sbSite]')?.title==='https://second-brain.yconlab.net','site')
        ensure(el('.sbArtwork figcaption')?.textContent.includes('fictif'),'illustration')
        ensure(el('#sbCredential')?.type==='password' && el('[data-do=sbCheckKey]')?.disabled, 'key gate')
        ensure(!el('[name=sbAccess]:checked'),'preselection')
        const dummy=selector=>{
          const input=el(selector)
          input.value='os_'+'0'.repeat(48)
          input.dispatchEvent(new Event('input',{bubbles:true}))
        }
        ensure(document.querySelectorAll('input[type=checkbox][name=sbAccess]').length===2,'two independent access options')
        layout()
        await tap('[data-do=sbDiagnostic]')
        ensure(!el('#sbCredential')&&el('#sbProbeKey').type==='password','diagnostic key gate')
        dummy('#sbProbeKey')
        ensure(el('[data-do=sbRunProbe]').disabled,'diagnostic consent')
        await tap('#sbProbeConsent')
        await tap('[data-do=sbRunProbe]')
        ensure(el('.sbTrace').textContent.includes('can_read = false · can_write = false'),'wire flags')
        ensure(el('.sbTrace').textContent.includes('read = false · write = false'),'decoded flags')
        ensure(!el('#sbProbeKey')&&!el('[data-do=sbBatch]')&&!el('[data-do=sbRead]'),'no credentials or session controls')
        layout()
        await tap('[data-do=sbKey]')
        ensure(el('#sbCredential').value===''&&!el('#sbKeyConsent').checked,'no saved key')
        dummy('#sbCredential')
        await tap('[name=sbAccess][value=read]')
        await tap('#sbKeyConsent')
        await tap('[name=sbAccess][value=write]')
        ensure(document.querySelectorAll('[name=sbAccess]:checked').length===2,'both selected')
        ensure(!el('#sbKeyConsent').checked&&el('[data-do=sbCheckKey]').disabled,'reset consent')
        await tap('#sbKeyConsent')
        await tap('[data-do=sbCheckKey]')
        ensure(el('#modal').textContent.includes('recherche et ajout sur confirmation'),'dual access')
        ensure(!el('#sbCredential')&&!el('[data-do=sbBatch]'),'no project, no transfer')
        await tap('#modal [data-do=close]')
        await tap('#side [data-do=sbLandingKey]')
        await tap('[data-do=sbProbe]')
        dummy('#sbProbeKey')
        ensure(el('[data-do=sbRunProbe]').disabled,'separate consent')
        await tap('#sbProbeConsent')
        await tap('[data-do=sbRunProbe]')
        ensure(el('#modal').textContent.includes('Lecture autorisée, écriture refusée'),'one-shot read only probe')
        layout()
        await tap('#modal [data-do=close]')
        await tap('#side [data-do=cliOpen]')
        const clients=[...document.querySelectorAll('#modal [data-do=cliConnect]')]
        ensure(clients.length===3&&clients.every(b=>b.disabled),'ineligible CLI')
        layout()
        await tap('#modal [data-do=manusApi]')
        ensure(el('#manusKey')?.type==='password','Manus API routing')
        layout()
        await tap('#modal [data-do=close]')
        await tap('#side [data-do=manusApi]')
        ensure(el('#manusKey')?.type==='password','Manus sidebar')
        ensure(window.errors.length===0,'script or RPC error')
        return 'WebKit 980 x 650: Second Brain, disabled CLI, Manus API and sidebar passed (mock bridge)'
        """
        view.callAsyncJavaScript(checks,arguments:[:],in:nil,in:.page) { result in
            switch result {
            case .success(let value):print(value); exit(0)
            case .failure(let e):print((e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e.localizedDescription);exit(1)
            }
        }
    }
}
