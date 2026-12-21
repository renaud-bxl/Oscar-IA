// Standalone QA target. It receives only the shipped public/ directory.
// No Node, native RPC, credentials, command execution or external browsing.
import AppKit
import WebKit

@main @MainActor final class VisualCheck: NSObject, NSApplicationDelegate, WKNavigationDelegate {
    private var window: NSWindow!
    private var web: WKWebView!
    static func main() {
        let app = NSApplication.shared
        let test = VisualCheck()
        app.delegate = test
        app.setActivationPolicy(.regular)
        withExtendedLifetime(test) { app.run() }
    }
    func applicationShouldTerminateAfterLastWindowClosed(_ sender:NSApplication) -> Bool { true }
    func webView(_ view:WKWebView, decidePolicyFor action:WKNavigationAction,
                 decisionHandler: @escaping (WKNavigationActionPolicy)->Void) {
        let allowed = Bundle.main.resourceURL!.appendingPathComponent("public/index.html")
        decisionHandler(action.request.url?.standardizedFileURL == allowed.standardizedFileURL ? .allow : .cancel)
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.appearance = NSAppearance(named:.darkAqua)
        let menu = NSMenu()
        let rootItem = NSMenuItem()
        let appMenu = NSMenu()
        appMenu.addItem(withTitle:"Fermer la fenêtre",action:#selector(NSWindow.performClose(_:)),keyEquivalent:"w")
        appMenu.addItem(withTitle:"Quitter le test",action:#selector(NSApplication.terminate(_:)),keyEquivalent:"q")
        rootItem.submenu = appMenu
        menu.addItem(rootItem)
        NSApp.mainMenu = menu
        DispatchQueue.main.asyncAfter(deadline:.now()+600) { NSApp.terminate(nil) }
        let root = Bundle.main.resourceURL!.appendingPathComponent("public")
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        let fixture = """
        window.fetch=()=>Promise.reject(Error('Offline'))
        window.oscarNative = async (action, data={}) => {
          switch(action) {
          case 'keyStatus':return {enabled:false,ids:[]}
          case 'init':return {projects:[],settings:{lang:'fr',done:true,defaults:[]},base:'/tmp'}
          case 'providers':return ['muse','genspark'].map(id=>({id,name:id==='muse'?'Muse':'Genspark Router',keyEnv:'TEST',modes:[{id:'api',name:'API',ready:false,models:[],defaultModel:'',detail:'Fictif'}]}))
          case 'hardware':return {models:[],cpu:'Fictif',ram:16}
          case 'sbExample':return {id:'sb-example',name:'Demo',demo:true,team:[],notes:[]}
          case 'sbStatus':return {mode:'off',personal:true,homeOnly:true}
          case 'sbConnect':{
            if(data.mode!=='both'||!data.confirmed)throw Error('Fixture only')
            const i=['0','1','2','3','4'].findIndex(v=>data.credential==='os_'+v.repeat(48))
            if(i<0)throw Error('Fixture only')
            if(i===1||i===2||i===4)return {sbFailure:i===1?'unauthorized':i===2?'forbidden':'protocol'}
            const allowed=i===3
            return {mode:allowed?'both':'restricted',personal:true,homeOnly:true,read:allowed,write:allowed,
              rights:{read:allowed,write:allowed},checkedAt:Date.now(),httpStatus:200}
          }
          case 'sbDiagnose':if(data.confirmed===true&&data.credential==='os_'+'0'.repeat(48))
            return {httpStatus:200,checkedAt:1800000000000,wire:{can_read:false,can_write:false},decoded:{read:false,write:false}}
            throw Error('Fixture only')
          case 'sbCheckReadOnly':if(data.confirmed===true&&data.credential==='os_'+'0'.repeat(48))
            return {accepted:true,read:true,write:false}
            throw Error('Fixture only')
          case 'sbDisconnect':return {mode:'off',personal:true,homeOnly:true}
          case 'oauthStatus':return {enabled:false,active:null,endpoint:'https://inescapable-nexus-brain-sync.base44.app/api/mcp'}
          case 'cliCheck':return {platform:'darwin',gencode:{found:false},embedded:{found:true,signature:'failed'},muse:{found:false},manusApp:true,museApp:true,gensparkApp:true,trustCheckFailed:true}
          case 'manusApi':if(data.op==='status')return {ok:true,connected:false,tracking:false}
          }
          throw Error('Hors ligne · action indisponible')
        }
        """
        config.userContentController.addUserScript(WKUserScript(source:fixture,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        web = WKWebView(frame:.zero,configuration:config)
        web.navigationDelegate=self
        let size = NSScreen.main?.visibleFrame.size ?? NSSize(width:1360,height:940)
        window=NSWindow(contentRect:NSRect(x:0,y:0,width:min(1140,size.width-24),height:min(770,size.height-60)),
                        styleMask:[.titled,.closable,.resizable],backing:.buffered,defer:false)
        window.title="Oscar IA · Test hors ligne V2 bêta 10 · Aucune clé réelle"
        window.contentView=web
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
        web.loadFileURL(root.appendingPathComponent("index.html"),allowingReadAccessTo:root)
    }
}
