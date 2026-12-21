// macOS. Run from the repository root. No network, no navigation to GitHub.
import AppKit
import WebKit

@main @MainActor final class InstallCheck: NSObject, WKNavigationDelegate {
    private var web: WKWebView!
    static func main() {
        let app = NSApplication.shared
        app.setActivationPolicy(.prohibited)
        let test = InstallCheck()
        test.start()
        DispatchQueue.main.asyncAfter(deadline: .now()+18) { print("WebKit timeout"); exit(2) }
        withExtendedLifetime(test) { app.run() }
    }

    private func start() {
        let docs = URL(fileURLWithPath:FileManager.default.currentDirectoryPath).appendingPathComponent("docs")
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        let fixtures = """
        window.mockZIP=false
        window.errors=[]
        window.addEventListener('error', () => window.errors.push('script'))
        window.fetch=async url=>{
            if (url!=='https://api.github.com/repos/renaud-bxl/Oscar-IA/releases?per_page=20') throw Error('Unexpected request')
            const names=['Oscar-IA-macOS-arm64.dmg','SHA256SUMS.txt']
            if (window.mockZIP) names.push('Oscar-IA-macOS-arm64.zip')
            const assets=names.map(name=>({name,size:45000000,state:'uploaded',browser_download_url:'https://github.com/renaud-bxl/Oscar-IA/releases/download/test/'+name}))
            return {ok:true,json:async()=>[{tag_name:'test',published_at:'2026-01-03T00:00:00Z',assets}]}
        }
        """
        config.userContentController.addUserScript(WKUserScript(source:fixtures,injectionTime:.atDocumentStart,forMainFrameOnly:true))
        let width=Int(CommandLine.arguments.dropFirst().first ?? "") ?? 1120
        web = WKWebView(frame:NSRect(x:0,y:0,width:width,height:820),configuration:config)
        web.navigationDelegate=self
        web.loadFileURL(docs.appendingPathComponent("install.html"),allowingReadAccessTo:docs)
    }
    func webView(_ view:WKWebView,didFinish navigation:WKNavigation!) {
        let checks = """
        const el=s=>document.querySelector(s)
        const delay=()=>new Promise(resolve=>setTimeout(resolve,140))
        const tap=async s=>{if(!el(s))throw Error('Missing '+s);el(s).click();await delay()}
        const ensure=(ok,s)=>{if(!ok)throw Error(s)}
        const visible=s=>el(s)?.getBoundingClientRect().width>0
        await delay()
        await tap('#mac-tab')
        await tap('[data-lang=fr]')
        ensure(visible('#mac-zip-note') && !visible('.zip-instructions') && visible('.dmg-instructions'),'DMG only')
        window.mockZIP=true
        await tap('#retry')
        for (const lang of ['fr','en']) {
            await tap('[data-lang='+lang+']')
            ensure(visible('.zip-instructions') && visible('.dmg-instructions') && !visible('#mac-zip-note'),'instructions')
            ensure(visible('#checksum-zip'),'checksum')
            const links=[...document.querySelectorAll('#mac-panel a.file')]
            ensure(links.length===2 && links[0].href.endsWith('.dmg') && links[1].href.endsWith('.zip'),'formats')
            ensure(links[1].textContent.includes(lang==='fr'?'via GitHub':'from GitHub'),'translation')
            for (const node of [...links,el('#mac-panel'),el('.instructions')]) {
                ensure(node.scrollWidth<=node.clientWidth+2 && node.getBoundingClientRect().right<=innerWidth+2,'horizontal overflow '+node.className)
            }
        }
        ensure(window.errors.length===0,'script error')
        return 'WebKit '+innerWidth+'px, DMG and mock ZIP, FR and EN OK'
        """
        view.callAsyncJavaScript(checks,arguments:[:],in:nil,in:.page) { result in
            switch result {
            case .success(let value):print(value); exit(0)
            case .failure(let e):print((e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e.localizedDescription);exit(1)
            }
        }
    }
}
