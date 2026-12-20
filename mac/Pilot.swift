import AppKit
import ApplicationServices

/// Les références AX restent en mémoire, dans un seul instantané à usage unique.
/// Le processus Node et les modèles ne reçoivent aucun accès aux API système.
// targets et busy appartiennent au MainActor. Seule la file série lit et modifie snapshot.
final class Pilot: @unchecked Sendable {
    private struct Failure: LocalizedError {
        private let detail: String
        init(_ text: String) { detail = text }
        var errorDescription: String? { detail }
    }
    private struct Item {
        let element: AXUIElement
        let line: String
        let kind: String
        let scrollBar: AXUIElement?
    }
    private struct Snapshot {
        let target: String
        let window: AXUIElement
        let title: String
        let items: [Item]
        let created = ProcessInfo.processInfo.systemUptime
    }
    private let queue = DispatchQueue(label: "oscar.pilot", qos: .userInitiated)
    private var snapshot: Snapshot?
    @MainActor private var targets: [String: NSRunningApplication] = [:]
    @MainActor private var busy = false

    static func allowed(_ name: String, _ bundle: String) -> Bool {
        let app = bundle.lowercased()
        if app.hasPrefix("com.apple.") {
            let safeApple = ["photos", "textedit", "preview", "safari", "music", "quicktimeplayerx",
                             "ical", "iwork.pages", "iwork.keynote", "iwork.numbers", "freeform", "finalcut"]
            if !safeApple.contains(String(app.dropFirst("com.apple.".count))) { return false }
        }
        let prohibited = ["password", "passwort", "1password", "bitwarden", "keepass", "keychain", "lastpass",
            "dashlane", "trousseau", "mots de passe", "nordpass", "protonpass", "proton pass", "enpass",
            "authenticator", "wallet", "banking", "terminal", "iterm", "warp", "ghostty", "wezterm",
            "alacritty", "kitty", "powershell", "hyper.", "console", "shell", "scripteditor", "automator",
            "vscode", "sublime", "jetbrains", "cursor", "xcode", "codex", "oscar", "systemsettings",
            "activity monitor", "accessibility", "outlook", "mail", "messages", "whatsapp", "telegram", "signal",
            "remote desktop", "teamviewer", "anydesk", "screensharing", "parallels", "vmware", "docker"]
        let both = (bundle + " " + name).lowercased()
        return !app.isEmpty && !prohibited.contains(where: { both.contains($0) })
    }

    private func eligible(_ app: NSRunningApplication) -> Bool {
        guard app.processIdentifier > 0, app.processIdentifier != getpid(), !app.isTerminated,
              app.activationPolicy == .regular, !app.isHidden, app.isFinishedLaunching,
              let name = app.localizedName, let bundle = app.bundleIdentifier else { return false }
        return Self.allowed(name, bundle)
    }

    @MainActor func handle(_ action: String, _ payload: [String: Any], reply: @escaping Oscar.Reply) {
        guard !busy else { return reply(nil, "Observation ou action déjà en cours.") }
        if action == "windows" {
            targets.removeAll()
            var result: [[String: String]] = []
            for app in NSWorkspace.shared.runningApplications where eligible(app) {
                let key = UUID().uuidString
                targets[key] = app
                result.append(["id": key, "name": app.localizedName ?? "Application"])
            }
            result.sort { ($0["name"] ?? "") < ($1["name"] ?? "") }
            return reply(result, nil)
        }
        guard let id = payload["target"] as? String, let app = targets[id], eligible(app) else {
            return reply(nil, "Application indisponible ou exclue. Actualise la liste.")
        }
        if !AXIsProcessTrusted() {
            if action == "observe" {
                let options = [kAXTrustedCheckOptionPrompt.takeUnretainedValue() as String: true]
                _ = AXIsProcessTrustedWithOptions(options as CFDictionary)
            }
            return reply(nil, "Autorise OSCAR IA dans Réglages Système › Confidentialité et sécurité › Accessibilité, puis observe à nouveau.")
        }
        busy = true
        queue.async {
            let result: Result<[String: String], Error> = Result {
                let old = self.snapshot
                self.snapshot = nil
                let pid = app.processIdentifier
                guard !app.isTerminated, !app.isHidden else { throw Failure("Application indisponible.") }
                let root = AXUIElementCreateApplication(pid)
                AXUIElementSetMessagingTimeout(root, 0.4)
                guard let window = self.frontWindow(root), self.owned(window, pid),
                      !self.flag(window, "AXMinimized"), (self.attr(window, "AXSheets") as? [AXUIElement] ?? []).isEmpty else {
                    throw Failure("Pas de fenêtre principale accessible. Affiche la fenêtre et ferme les boîtes de dialogue.")
                }
                let title = self.string(window, "AXTitle")
                guard !Self.privateText(title) else { throw Failure("Fenêtre sensible exclue du pilotage.") }
                if action == "observe" {
                    let items = self.read(window, pid)
                    guard !items.isEmpty else { throw Failure("Aucun élément accessible dans cette fenêtre.") }
                    self.snapshot = Snapshot(target: id, window: window, title: title, items: items)
                    return ["text": items.enumerated().map { "[\($0.offset + 1)] \($0.element.line)" }.joined(separator: "\n")]
                }
                guard action == "perform", let old, old.target == id, CFEqual(old.window, window),
                      old.title == title, ProcessInfo.processInfo.systemUptime - old.created < 120,
                      let index = payload["index"] as? Int, index > 0, index <= old.items.count,
                      let kind = payload["kind"] as? String, let text = payload["text"] as? String else {
                    throw Failure("Action hors contexte. Observe à nouveau la fenêtre.")
                }
                let item = old.items[index-1]
                guard self.owned(item.element, pid), self.belongs(item.element, to: window),
                      let fresh = self.describe(item.element, pid), fresh.line == item.line,
                      fresh.kind == kind, self.flag(item.element, "AXEnabled"),
                      !Self.forbidden(item.line), !app.isTerminated, !app.isHidden else {
                    throw Failure("Élément modifié, indisponible ou sensible. Observe à nouveau la fenêtre.")
                }
                let result: AXError
                switch kind {
                case "click":
                    result = AXUIElementPerformAction(item.element, kAXPressAction as CFString)
                case "type":
                    guard Self.safeInput(text) else { throw Failure("Saisie refusée. Utilise du texte simple.") }
                    result = AXUIElementSetAttributeValue(item.element, kAXValueAttribute as CFString, text as CFString)
                case "scroll":
                    guard let bar = fresh.scrollBar, let prior = item.scrollBar, CFEqual(bar, prior),
                          ["up", "down"].contains(text), self.owned(bar, pid), self.belongs(bar, to: window) else {
                        throw Failure("Défilement indisponible pour cet élément.")
                    }
                    let operation = text == "up" ? "AXDecrement" : "AXIncrement"
                    guard self.actions(bar).contains(operation) else { throw Failure("Direction indisponible.") }
                    result = AXUIElementPerformAction(bar, operation as CFString)
                default: throw Failure("Action non prise en charge.")
                }
                guard result == .success else { throw Failure("L’application n’a pas confirmé cette action. Vérifie la fenêtre.") }
                return ["status": "ok"]
            }
            DispatchQueue.main.async {
                self.busy = false
                switch result {
                case .success(let value): reply(value, nil)
                case .failure(let error): reply(nil, error.localizedDescription)
                }
            }
        }
    }

    private func attr(_ item: AXUIElement, _ name: String) -> CFTypeRef? {
        var value: CFTypeRef?
        return AXUIElementCopyAttributeValue(item, name as CFString, &value) == .success ? value : nil
    }
    private func string(_ item: AXUIElement, _ name: String) -> String {
        guard let text = attr(item, name) as? String else { return "" }
        return String(text.prefix(240)).split(whereSeparator: { $0.isWhitespace }).joined(separator: " ")
    }
    private func flag(_ item: AXUIElement, _ name: String) -> Bool {
        (attr(item, name) as? Bool) == true
    }
    private func pointer(_ item: AXUIElement, _ name: String) -> AXUIElement? {
        guard let ref = attr(item, name), CFGetTypeID(ref) == AXUIElementGetTypeID() else { return nil }
        return (ref as! AXUIElement)
    }
    private func frontWindow(_ app: AXUIElement) -> AXUIElement? {
        pointer(app, "AXFocusedWindow") ?? pointer(app, "AXMainWindow")
    }
    private func owned(_ item: AXUIElement, _ pid: pid_t) -> Bool {
        var actual: pid_t = -1
        return AXUIElementGetPid(item, &actual) == .success && actual == pid
    }
    private func belongs(_ item: AXUIElement, to window: AXUIElement) -> Bool {
        guard let owner = pointer(item, "AXWindow") else { return false }
        return CFEqual(owner, window)
    }
    private func actions(_ item: AXUIElement) -> [String] {
        var names: CFArray?
        guard AXUIElementCopyActionNames(item, &names) == .success else { return [] }
        return names as? [String] ?? []
    }

    static func privateText(_ text: String) -> Bool {
        let lower = text.lowercased()
        if ["password", "securetext", "passwort", "wachtwoord", "mot de passe", "passcode", "passkey", "secret",
            "numéro de carte", "credit card", "carte bancaire", "api_key", "api key", "api-key", "clé api",
            "authentification", "authenticator", "one time code", "vérification", "access token", "otp code",
            "recovery phrase", "private key", "cvv"].contains(where: { lower.contains($0) }) { return true }
        return lower.range(of: #"(sk-|ghp_)[a-z0-9_-]{12,}|(?:\d[ -]?){15,19}|[a-z0-9_-]{24,}\.[a-z0-9_-]{20,}"#, options: .regularExpression) != nil
    }
    static func forbidden(_ text: String) -> Bool {
        privateText(text) || text.range(of: #"(?i)\b(send|envoy\w*|submit|publier|publish|buy|payer|acheter|order|bank|virement|transfer|delete|supprim\w*|discard|effacer|corbeille|trash|install\w*|allow|grant|autoriser|permission\w*|sign in|log ?in|sudo|execute|terminal|shell|console|script|run)\b"#, options: .regularExpression) != nil
    }
    static func safeInput(_ text: String) -> Bool {
        text.count <= 1000 && !forbidden(text) && text.rangeOfCharacter(from: .controlCharacters) == nil &&
        text.range(of: #"(?i)(https?://|javascript:|file:|data:|\$\(|\b(?:curl|wget|bash|zsh|osascript)\b)"#, options: .regularExpression) == nil
    }

    private func describe(_ item: AXUIElement, _ pid: pid_t) -> Item? {
        let role = string(item, "AXRole")
        guard !role.isEmpty, !flag(item, "AXHidden"), !Self.privateText(role + " " + string(item, "AXSubrole")) else { return nil }
        let field = ["AXTextField", "AXTextArea", "AXComboBox"].contains(role)
        let press = ["AXButton", "AXCheckBox", "AXRadioButton", "AXMenuButton", "AXPopUpButton", "AXLink",
                     "AXDisclosureTriangle", "AXTab", "AXMenuItem"].contains(role)
        let scroll = role == "AXScrollArea"
        var labels = [String]()
        for attr in field ? ["AXTitle","AXDescription","AXPlaceholderValue","AXIdentifier"] : ["AXTitle","AXDescription"] {
            let label = string(item, attr)
            if Self.privateText(label) { return nil }
            if attr != "AXIdentifier", !label.isEmpty, !labels.contains(label) { labels.append(label) }
        }
        // Une saisie remplace la valeur entière. Ne jamais rendre modifiable
        // un contenu dont la prévisualisation est tronquée ou multilignes.
        var canReplace = false
        if field {
            if let raw = attr(item, "AXValue") as? String {
                canReplace = raw.count <= 200 && raw == string(item, "AXValue") &&
                    labels.joined(separator: " · ").count + raw.count + 3 <= 260
            }
        }
        if field || role == "AXStaticText" {
            let value = string(item, "AXValue")
            guard !Self.privateText(value) else { return nil }
            if !value.isEmpty && !labels.contains(value) { labels.append(value) }
        }
        if labels.isEmpty && !field && !scroll { return nil }
        let caption = String(labels.joined(separator: " · ").prefix(260))
        var line = role + (caption.isEmpty ? "" : " · " + caption)
        var kind = ""
        var bar: AXUIElement?
        if (press || field || scroll), !Self.forbidden(line), flag(item, "AXEnabled") {
            if press && actions(item).contains("AXPress") { kind = "click" }
            else if field && canReplace {
                var settable = DarwinBoolean(false)
                if AXUIElementIsAttributeSettable(item, kAXValueAttribute as CFString, &settable) == .success, settable.boolValue { kind = "type" }
            } else if scroll, let ref = pointer(item, "AXVerticalScrollBar"), owned(ref, pid),
                      actions(ref).contains(where: { $0 == "AXIncrement" || $0 == "AXDecrement" }) {
                bar = ref
                kind = "scroll"
            }
        }
        if !kind.isEmpty { line += " {\(kind)}" }
        return Item(element: item, line: line, kind: kind, scrollBar: bar)
    }

    private func read(_ window: AXUIElement, _ pid: pid_t) -> [Item] {
        var items: [Item] = []
        var visited = 0, length = 0
        let end = ProcessInfo.processInfo.systemUptime + 5.0
        func visit(_ current: AXUIElement, _ depth: Int) {
            guard depth < 24, visited < 500, items.count < 150, length < 14500,
                  ProcessInfo.processInfo.systemUptime < end, owned(current, pid) else { return }
            visited += 1
            if flag(current, "AXHidden") || Self.privateText(string(current, "AXSubrole")) { return }
            if let item = describe(current, pid) {
                length += item.line.utf16.count + 8
                items.append(item)
            }
            if ["AXTextField","AXTextArea","AXComboBox","AXStaticText"].contains(string(current, "AXRole")) { return }
            var children: CFArray?
            if AXUIElementCopyAttributeValues(current, kAXChildrenAttribute as CFString, 0, 100, &children) == .success,
               let list = children as? [AXUIElement] {
                for child in list { visit(child, depth + 1) }
            }
        }
        visit(window, 0)
        return items
    }
}
