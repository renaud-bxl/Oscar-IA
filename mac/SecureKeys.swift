import Foundation
import Security

// Dedicated to Oscar IA. Never enumerate or return other applications' secrets.
enum SecureKeys {
    static let service = Bundle.main.bundleIdentifier == "be.oscaria.desktop.preview.build4"
        ? "be.oscaria.desktop.preview.build4.oscar-g.v1" : "be.oscaria.desktop.oscar-g.v1"
    static let names = ["openai":"OPENAI_API_KEY","claude":"ANTHROPIC_API_KEY","gemini":"GEMINI_API_KEY",
      "muse":"MODEL_API_KEY","mistral":"MISTRAL_API_KEY","deepseek":"DEEPSEEK_API_KEY","lmstudio":"LM_API_TOKEN"]
    static func query(_ id: String) -> [String:Any] {
        [kSecClass as String:kSecClassGenericPassword,kSecAttrService as String:service,kSecAttrAccount as String:id]
    }
    static func read(_ id:String) -> String? {
        guard names[id] != nil else { return nil }
        var q = query(id), data:CFTypeRef?
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        guard SecItemCopyMatching(q as CFDictionary,&data) == errSecSuccess,let value=data as? Data else {return nil}
        return String(data:value,encoding:.utf8)
    }
    static func update(_ id:String, value:String?) -> Bool {
        guard names[id] != nil else {return false}
        var q=query(id)
        if let value {
            guard !value.isEmpty,value.utf8.count<=8192,!value.contains("\u{0}") else {return false}
            let attrs=[kSecValueData as String:Data(value.utf8)]
            let state=SecItemUpdate(q as CFDictionary,attrs as CFDictionary)
            if state == errSecSuccess {return true}
            if state != errSecItemNotFound {return false}
            q[kSecAttrAccessible as String]=kSecAttrAccessibleWhenUnlockedThisDeviceOnly
            q[kSecValueData as String]=Data(value.utf8)
            return SecItemAdd(q as CFDictionary,nil) == errSecSuccess
        }
        let status=SecItemDelete(q as CFDictionary)
        return status == errSecSuccess || status == errSecItemNotFound
    }
}
