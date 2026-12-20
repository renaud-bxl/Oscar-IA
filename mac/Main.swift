import AppKit
import WebKit
import UniformTypeIdentifiers
import Darwin

/// The browser has no local HTTP endpoint. Only the main, bundled page
/// can submit a request to this app's own Node process over its stdin.
@MainActor final class Oscar: NSObject, NSApplicationDelegate, WKScriptMessageHandlerWithReply, WKNavigationDelegate, WKUIDelegate {
    typealias Reply = @MainActor (Any?, String?) -> Void
    private var window: NSWindow!
    private var web: WKWebView!
    private var page: URL!
    private var node: Process?
    private let input = Pipe()
    private let writer = DispatchQueue(label: "oscar.writer")
    private var pending: [String: Reply] = [:]
    private var closing = false
    private var storedKeys = Set<String>()
    private var panelOpen = false
    private let pilot = Pilot()

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.appearance = NSAppearance(named: .darkAqua)
        makeMenu()
        guard let resources = Bundle.main.resourceURL else { return fail("Dossier Resources introuvable.") }
        page = resources.appendingPathComponent("public/index.html")
        let script = resources.appendingPathComponent("bridge.mjs")
        guard [page!, script].allSatisfy({ FileManager.default.isReadableFile(atPath: $0.path) }) else {
            return fail("L’application est incomplète. Vérifie la présence de public/index.html et bridge.mjs.")
        }
        guard startNode(script) else { return }

        let content = WKUserContentController()
        let javascript = """
        Object.defineProperty(window, 'oscarNative', {
            value: (action, payload = {}) => window.webkit.messageHandlers.oscar.postMessage({action, payload})
        });
        """
        content.addUserScript(WKUserScript(source: javascript, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        content.addScriptMessageHandler(self, contentWorld: .page, name: "oscar")
        let config = WKWebViewConfiguration()
        config.websiteDataStore = .nonPersistent()
        config.userContentController = content
        config.preferences.javaScriptCanOpenWindowsAutomatically = false
        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.underPageBackgroundColor = NSColor(calibratedWhite: 0.065, alpha: 1)
        let bounds = NSScreen.main?.visibleFrame.size ?? NSSize(width: 1440, height: 980)
        let size = NSSize(width: min(1380, bounds.width - 24), height: min(880, bounds.height - 60))
        window = NSWindow(contentRect: NSRect(origin: .zero, size: size),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable],
                          backing: .buffered, defer: false)
        window.title = "Oscar IA"
        window.contentMinSize = NSSize(width: min(size.width, 980), height: min(size.height, 650))
        window.isReleasedWhenClosed = false
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        web.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent())
    }

    private func makeMenu() {
        let bar = NSMenu()
        func menu(_ name: String) -> NSMenu {
            let item = NSMenuItem()
            let submenu = NSMenu(title: name)
            bar.addItem(item)
            item.submenu = submenu
            return submenu
        }
        let app = menu("Oscar IA")
        app.addItem(withTitle: "Masquer Oscar IA", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        app.addItem(.separator())
        app.addItem(withTitle: "Quitter Oscar IA", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let edit = menu("Édition")
        for (title, action, key) in [("Annuler", "undo:", "z"), ("Rétablir", "redo:", "Z"),
                                    ("Couper", "cut:", "x"), ("Copier", "copy:", "c"),
                                    ("Coller", "paste:", "v"), ("Tout sélectionner", "selectAll:", "a")] {
            edit.addItem(withTitle: title, action: NSSelectorFromString(action), keyEquivalent: key)
        }
        let windows = menu("Fenêtre")
        windows.addItem(withTitle: "Réduire", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windows.addItem(withTitle: "Fermer", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        NSApp.windowsMenu = windows
        NSApp.mainMenu = bar
    }

    private func fail(_ message: String) {
        if closing { return }
        let dialog = NSAlert()
        dialog.alertStyle = .critical
        dialog.messageText = "Oscar IA"
        dialog.informativeText = message
        dialog.addButton(withTitle: "Quitter")
        NSApp.activate(ignoringOtherApps: true)
        dialog.runModal()
        NSApp.terminate(nil)
    }

    private func nodePath(_ paths: [String]) -> URL? {
        for directory in paths where directory.hasPrefix("/") {
            let url = URL(fileURLWithPath: directory).appendingPathComponent("node")
            if !FileManager.default.isExecutableFile(atPath: url.path) { continue }
            let check = Process(), result = Pipe()
            check.executableURL = url
            check.arguments = ["--version"]
            check.standardOutput = result
            check.standardError = FileHandle.nullDevice
            do { try check.run() } catch { continue }
            check.waitUntilExit()
            let version = String(decoding: result.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
            if check.terminationStatus == 0,
               let major = Int(version.dropFirst().prefix(while: { $0.isNumber })), major >= 22 { return url }
        }
        return nil
    }

    private func startNode(_ script: URL) -> Bool {
        var env = ProcessInfo.processInfo.environment
        var paths = (env["PATH"] ?? "").split(separator: ":").map(String.init).filter { $0.hasPrefix("/") }
        for directory in ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"] where !paths.contains(directory) {
            paths.append(directory)
        }
        let localRuntime = script.deletingLastPathComponent().appendingPathComponent("runtime").path
        guard let binary = nodePath([localRuntime] + paths) else {
            let code = Locale.preferredLanguages.first?.prefix(2) ?? "fr"
            let dialog = NSAlert()
            dialog.messageText = "Oscar IA · Node.js 22+"
            dialog.informativeText = code == "nl" ? "Installeer Node.js LTS en open Oscar IA opnieuw." : code == "fr" ? "Installe Node.js LTS, puis relance Oscar IA." : "Install Node.js LTS and reopen Oscar IA."
            dialog.addButton(withTitle: code == "fr" ? "Télécharger Node.js" : "Download Node.js")
            dialog.addButton(withTitle: code == "fr" ? "Quitter" : code == "nl" ? "Sluiten" : "Quit")
            if dialog.runModal() == .alertFirstButtonReturn, let url = URL(string: "https://nodejs.org/en/download") {
                NSWorkspace.shared.open(url)
            }
            NSApp.terminate(nil)
            return false
        }
        env["PATH"] = paths.joined(separator: ":")
        env["OSCAR_MAC_DESKTOP"] = "1"
        env["UV_THREADPOOL_SIZE"] = "12"
        for (name, variable) in SecureKeys.names {
            if let key = SecureKeys.read(name) {
                env[variable] = key
                storedKeys.insert(name)
            }
        }
        let child = Process(), output = Pipe()
        child.environment = env
        child.executableURL = binary
        child.currentDirectoryURL = script.deletingLastPathComponent()
        child.arguments = [script.path]
        child.standardInput = input
        child.standardOutput = output
        child.standardError = FileHandle.standardError
        do { try child.run() } catch {
            fail("Impossible de lancer le moteur local. " + error.localizedDescription)
            return false
        }
        node = child
        let stream = output.fileHandleForReading
        DispatchQueue.global(qos: .userInitiated).async {
            var bytes = Data()
            while true {
                let chunk = stream.availableData
                if chunk.isEmpty { break }
                bytes.append(chunk)
                while let newline = bytes.firstIndex(of: 10) {
                    let line = Data(bytes[..<newline])
                    bytes.removeSubrange(...newline)
                    DispatchQueue.main.async { self.received(line) }
                }
            }
            DispatchQueue.main.async {
                if !self.closing {
                    self.flush("Le moteur local s’est arrêté.")
                    self.fail("Le moteur local s’est arrêté. Relance Oscar IA.")
                }
            }
        }
        return true
    }

    private func received(_ line: Data) {
        guard !closing, let obj = try? JSONSerialization.jsonObject(with: line) as? [String: Any],
              let id = obj["id"] as? String, let reply = pending.removeValue(forKey: id) else { return }
        if let message = obj["error"] as? String { reply(nil, message) }
        else { reply(obj["value"], nil) }
    }

    private func flush(_ reason: String) {
        let calls = pending
        pending.removeAll()
        for reply in calls.values { reply(nil, reason) }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler: @escaping @MainActor (Any?, String?) -> Void) {
        guard !closing, message.webView === web, message.frameInfo.isMainFrame,
              trusted(message.frameInfo.request.url), let request = message.body as? [String: Any],
              var action = request["action"] as? String else { return replyHandler(nil, "Requête refusée.") }
        if ["windows","observe","perform"].contains(action) {
            return pilot.handle(action, request["payload"] as? [String: Any] ?? [:], reply: replyHandler)
        }
        if action == "folder" || action == "gguf" {
            let suggested=(request["payload"] as? [String:Any])?["models"] as? String
            return choose(folder: action == "folder", suggested:suggested, reply: replyHandler)
        }
        guard node?.isRunning == true else { return replyHandler(nil, "Moteur indisponible.") }
        guard pending.count < 128 else { return replyHandler(nil, "Trop de requêtes simultanées.") }
        let id = UUID().uuidString
        if action == "keyStatus" {
            return replyHandler(["enabled":true, "ids":Array(storedKeys)],nil)
        }
        var payload=request["payload"] as? [String:Any] ?? [:]
        var callback:Reply = replyHandler
        if action == "keyStore" || action == "keyForget" {
            guard let name=payload["id"] as? String, SecureKeys.names[name] != nil else {return replyHandler(nil,"Unknown provider")}
            let save=action=="keyStore"
            let key=(payload["key"] as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines)
            guard !save || !key.isEmpty else {return replyHandler(nil,"Empty key")}
            action="key"
            payload=["id":name,"key":save ? key : ""]
            callback = { [weak self] value, problem in
                if let problem {return replyHandler(nil,problem)}
                guard SecureKeys.update(name,value:save ? key : nil) else {
                    return replyHandler(nil,"Keychain unavailable · Trousseau indisponible · Sleutelhanger niet beschikbaar")
                }
                if save {self?.storedKeys.insert(name)} else {self?.storedKeys.remove(name)}
                replyHandler(true,nil)
            }
        }
        let json: [String: Any] = ["id":id, "action":action,"payload":payload]
        guard JSONSerialization.isValidJSONObject(json),
              var bytes = try? JSONSerialization.data(withJSONObject: json) else {
            return replyHandler(nil, "Requête incorrecte.")
        }
        bytes.append(10)
        pending[id] = callback
        let handle = input.fileHandleForWriting
        writer.async { [bytes] in
            do { try handle.write(contentsOf: bytes) } catch {
                DispatchQueue.main.async { self.pending.removeValue(forKey: id)?(nil, "Connexion locale interrompue.") }
            }
        }
    }

    private func choose(folder: Bool, suggested: String?, reply: @escaping Reply) {
        guard !panelOpen else { return reply(nil, "Un sélecteur est déjà ouvert.") }
        let panel = NSOpenPanel()
        panel.canChooseDirectories = folder
        panel.canCreateDirectories = folder
        panel.canChooseFiles = !folder
        panel.allowsMultipleSelection = false
        panel.prompt = folder ? "Choisir ce dossier" : "Ajouter le modèle"
        if folder, let suggested, suggested.hasPrefix("/Volumes/"), !suggested.contains("/../") {
            panel.directoryURL=URL(fileURLWithPath:suggested,isDirectory:true)
            panel.canCreateDirectories=false
            panel.message="Sélectionne la bibliothèque de modèles · Select the model folder · Kies de map met modellen"
        }
        if !folder, let gguf = UTType(filenameExtension: "gguf") { panel.allowedContentTypes = [gguf] }
        panelOpen = true
        panel.beginSheetModal(for: window) { result in
            self.panelOpen = false
            reply(result == .OK ? panel.url?.path ?? "" : "", nil)
        }
    }

    private func trusted(_ url: URL?) -> Bool {
        guard let url, url.isFileURL, url.host == nil || url.host == "" || url.host == "localhost" else { return false }
        return url.standardizedFileURL.path == page.standardizedFileURL.path
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction,
                 decisionHandler: @escaping @MainActor (WKNavigationActionPolicy) -> Void) {
        decisionHandler(action.targetFrame?.isMainFrame == true && trusted(action.request.url) ? .allow : .cancel)
    }

    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        flush("L’interface a été rechargée.")
        if !closing { view.loadFileURL(page, allowingReadAccessTo: page.deletingLastPathComponent()) }
    }

    private func dialog(_ text: String, confirm: Bool = false) -> NSAlert {
        let alert = NSAlert()
        alert.messageText = "Oscar IA"
        alert.informativeText = text
        alert.addButton(withTitle: "OK")
        if confirm { alert.addButton(withTitle: "Annuler").keyEquivalent = "\u{1b}" }
        return alert
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor () -> Void) {
        dialog(message).beginSheetModal(for: window) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (Bool) -> Void) {
        dialog(message, confirm: true).beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?,
                 initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping @MainActor (String?) -> Void) {
        let alert = dialog(prompt, confirm: true)
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 340, height: 24))
        field.stringValue = defaultText ?? ""
        alert.accessoryView = field
        alert.window.initialFirstResponder = field
        alert.beginSheetModal(for: window) { completionHandler($0 == .alertFirstButtonReturn ? field.stringValue : nil) }
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ notification: Notification) {
        closing = true
        flush("Fermeture d’Oscar IA.")
        web?.configuration.userContentController.removeScriptMessageHandler(forName: "oscar", contentWorld: .page)
        guard let child = node, child.isRunning else { return }
        try? input.fileHandleForWriting.close()
        for _ in 0..<20 where child.isRunning { usleep(25_000) }
        if child.isRunning { child.terminate() }
        for _ in 0..<40 where child.isRunning { usleep(25_000) }
        if child.isRunning { kill(child.processIdentifier, SIGKILL) }
    }
}

@main enum Launcher {
    @MainActor static func main() {
        signal(SIGPIPE, SIG_IGN)
        let app = NSApplication.shared
        let delegate = Oscar()
        app.setActivationPolicy(.regular)
        app.delegate = delegate
        withExtendedLifetime(delegate) { app.run() }
    }
}
