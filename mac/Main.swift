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
    private var installer: Process?
    private var installing: NSAlert?
    private var lightPreview: Bool {
        preview && Bundle.main.object(forInfoDictionaryKey:"OscarLightPreview") as? Bool == true
    }
    private func local(_ fr:String, _ en:String, _ nl:String) -> String {
        switch Locale.preferredLanguages.first?.prefix(2) {
        case "fr": return fr
        case "nl": return nl
        default: return en
        }
    }
    private let input = Pipe()
    private let writer = DispatchQueue(label: "oscar.writer")
    private var pending: [String: Reply] = [:]
    private var closing = false
    private var storedKeys = Set<String>()
    private var panelOpen = false
    private let pilot = Pilot()
    private let preview = Bundle.main.bundleIdentifier == "be.oscaria.desktop.preview.v2b10"

    func applicationDidFinishLaunching(_ notification: Notification) {
        NSApp.appearance = NSAppearance(named: .darkAqua)
        makeMenu()
        guard let resources = Bundle.main.resourceURL else { return fail("Dossier Resources introuvable.") }
        page = resources.appendingPathComponent("public/index.html")
        let script = resources.appendingPathComponent("bridge.mjs")
        guard [page!, script].allSatisfy({ FileManager.default.isReadableFile(atPath: $0.path) }) else {
            return fail("L’application est incomplète. Vérifie la présence de public/index.html et bridge.mjs.")
        }
        let runtime = resources.appendingPathComponent("runtime")
        if lightPreview {
            if let system = nodePath(["/opt/homebrew/bin", "/usr/local/bin"]) {
                startInterface(script, binary:system)
            } else if Bundle.main.object(forInfoDictionaryKey:"OscarLocalOnly") as? Bool == true {
                return fail(local(
                    "Node.js 22 ou plus récent est introuvable dans /opt/homebrew/bin et /usr/local/bin. Cet aperçu ne télécharge aucun moteur.",
                    "Node.js 22 or later was not found in /opt/homebrew/bin or /usr/local/bin. This preview will not download a runtime.",
                    "Node.js 22 of hoger is niet gevonden in /opt/homebrew/bin of /usr/local/bin. Deze testversie downloadt geen runtime."))
            } else {
                setupRuntime(script)
            }
            return
        }
        // Public packages are always complete. Never execute an unrelated
        // program on PATH to repair a damaged or incomplete application.
        guard FileManager.default.isReadableFile(atPath:runtime.appendingPathComponent("LICENSE").path),
              let bundled = nodePath([runtime.path],requiredVersion:"v24.24.0") else {
            return fail(local("Le moteur intégré est incomplet. Réinstalle le paquet Oscar IA officiel.",
              "The bundled engine is incomplete. Reinstall the official Oscar IA package.",
              "De ingebouwde motor is onvolledig. Installeer het officiële Oscar IA-pakket opnieuw."))
        }
        startInterface(script, binary:bundled)
    }

    private func setupRuntime(_ script:URL) {
        let home = FileManager.default.homeDirectoryForCurrentUser
        let runtime = home.appendingPathComponent("Library/Application Support/be.oscaria.desktop.preview.v2b10/node-v24.24.0-darwin-arm64/bin/node")
        let cached = FileManager.default.fileExists(atPath:runtime.path)
        let task = Process()
        task.executableURL = URL(fileURLWithPath:"/bin/bash")
        task.arguments = [script.deletingLastPathComponent().appendingPathComponent("runtime-setup.sh").path]
        task.environment = ["PATH":"/usr/bin:/bin","HOME":home.path,"LC_ALL":"C"]
        task.standardInput = FileHandle.nullDevice
        task.standardOutput = FileHandle.nullDevice
        task.standardError = FileHandle.nullDevice
        let progress = NSAlert()
        progress.messageText = local("Préparation d’Oscar IA","Preparing Oscar IA","Oscar IA voorbereiden")
        progress.informativeText = cached ?
            local("Vérification du moteur privé…","Checking the private engine…","Privémotor controleren…") :
            local("Récupération du moteur Node.js 24.24.0 depuis nodejs.org pour Oscar uniquement. Aucune modification du système.",
                  "Getting Node.js 24.24.0 from nodejs.org for Oscar only. No system changes.",
                  "Node.js 24.24.0 wordt alleen voor Oscar opgehaald van nodejs.org. Geen systeemwijzigingen.")
        let indicator = NSProgressIndicator(frame:NSRect(x:0,y:0,width:280,height:16))
        indicator.isIndeterminate = true
        indicator.startAnimation(nil)
        progress.accessoryView = indicator
        let cancel = progress.addButton(withTitle:local("Annuler","Cancel","Annuleren"))
        cancel.target = self
        cancel.action = #selector(cancelInstall)
        installer = task
        installing = progress
        task.terminationHandler = { [weak self] process in
            let status = process.terminationStatus
            DispatchQueue.main.async {
                guard let self, !self.closing, self.installer === process else { return }
                self.installer = nil
                self.installing?.window.orderOut(nil)
                self.installing = nil
                guard status == 0 else {
                    if status == 2 {
                        return self.fail(self.local("Téléchargement impossible. Vérifie ta connexion puis rouvre Oscar.",
                            "Download failed. Check your connection and reopen Oscar.",
                            "Download mislukt. Controleer je verbinding en open Oscar opnieuw."))
                    }
                    return self.fail(self.local("Le moteur privé n’a pas pu être vérifié. Utilise le paquet complet d’Oscar IA.",
                        "The private engine could not be verified. Use the full Oscar IA package.",
                        "De privémotor kon niet worden gecontroleerd. Gebruik het volledige Oscar IA-pakket."))
                }
                self.startInterface(script,binary:runtime)
            }
        }
        do { try task.run() } catch {
            installer = nil
            installing = nil
            return fail(local("Préparation impossible.","Setup could not start.","Installatie kan niet starten."))
        }
        progress.window.center()
        progress.window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps:true)
    }

    @objc private func cancelInstall() {
        NSApp.terminate(nil)
    }

    private func startInterface(_ script: URL, binary: URL) {
        guard startNode(script,binary:binary) else { return }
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
        let build = Bundle.main.object(forInfoDictionaryKey:"CFBundleVersion") as? String ?? ""
        let label = local("V2 bêta ", "V2 beta ", "V2 bèta ") + build
        let mode = lightPreview ? local("Léger", "Light", "Licht") : local("Node intégré", "Bundled Node", "Ingebouwde Node")
        window.title = preview ? "Oscar IA · " + local("Aperçu ", "Preview ", "Voorbeeld ") + label + " · " + mode : "Oscar IA · " + label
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

    // Keep a legacy Muse credential out of both Node processes, including
    // the version check. No access to its existing Keychain entry is needed.
    private var nodeEnvironment: [String: String] {
        let environment = ProcessInfo.processInfo.environment
        if preview {
            let allowed = Set(["PATH", "HOME", "USER", "LOGNAME", "TMPDIR", "LANG", "LC_ALL", "SHELL"])
            return environment.filter { allowed.contains($0.key) }
        }
        return environment.filter {
            !$0.key.hasPrefix("DYLD_") && !$0.key.hasPrefix("NODE_") &&
            !["MODEL_API_KEY", "META_API_KEY", "GENSPARK_ROUTER_KEY", "GSK_API_KEY"].contains($0.key)
        }
    }

    private func nodePath(_ paths: [String], requiredVersion: String? = nil) -> URL? {
        for directory in paths where directory.hasPrefix("/") {
            let url = URL(fileURLWithPath: directory).appendingPathComponent("node")
            if !FileManager.default.isExecutableFile(atPath: url.path) { continue }
            let check = Process(), result = Pipe()
            check.environment = ["PATH":"/usr/bin:/bin"]
            check.executableURL = url
            check.arguments = ["--version"]
            check.standardOutput = result
            check.standardError = FileHandle.nullDevice
            do { try check.run() } catch { continue }
            check.waitUntilExit()
            let version = String(decoding: result.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self)
            if check.terminationStatus == 0, version.hasPrefix("v"),
               requiredVersion == nil || requiredVersion == version.trimmingCharacters(in:.whitespacesAndNewlines),
               let major = Int(version.dropFirst().prefix(while: { $0.isNumber })), major >= 22 { return url }
        }
        return nil
    }

    private func startNode(_ script: URL, binary: URL) -> Bool {
        var env = nodeEnvironment
        var paths = (env["PATH"] ?? "").split(separator: ":").map(String.init).filter { $0.hasPrefix("/") }
        for directory in ["/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", "/bin"] where !paths.contains(directory) {
            paths.append(directory)
        }
        env["PATH"] = paths.joined(separator: ":")
        env["OSCAR_MAC_DESKTOP"] = "1"
        env["OSCAR_PREVIEW"] = preview ? "1" : "0"
        if preview {
            // engine.mjs and store.mjs otherwise share the installed app’s model directory.
            env["OSCAR_HOME"] = FileManager.default.homeDirectoryForCurrentUser
                .appendingPathComponent(".oscar-ia-preview-v2b10").path
        }
        env["UV_THREADPOOL_SIZE"] = "12"
        for (name, variable) in SecureKeys.names where !preview && name != "muse" {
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
            return replyHandler(["enabled":!preview, "ids":Array(storedKeys)],nil)
        }
        var payload=request["payload"] as? [String:Any] ?? [:]
        if ["keyStore","keyForget"].contains(action),
            preview || ["muse","genspark"].contains(payload["id"] as? String ?? "") {
            return replyHandler(nil,"Clé de session uniquement.")
        }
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
        if let task = installer, task.isRunning { task.terminate() }
        installer = nil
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
