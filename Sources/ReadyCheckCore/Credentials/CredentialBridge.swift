import Foundation
import Security

@objc(ReadyCheckCredentialAccess)
protocol CredentialAccess {
    func access(_ account: String, operation: String, data: Data?, interactive: Bool,
                reply: @escaping (Int32, Data?) -> Void)
}

enum CredentialBridge {
    // Called only from the serial Keychain queue. Never retry a failed write via another identity.
    static func request(_ key: CredentialKey, operation: String, data: Data? = nil,
                        interactive: Bool = false) throws -> Data? {
        guard let id = Bundle.main.bundleIdentifier,
              let requirement = Bundle.main.object(forInfoDictionaryKey: "CredentialPeer") as? String else {
            throw KeychainCredentialStoreError.unexpectedStatus(errSecNotAvailable)
        }
        let connection = NSXPCConnection(serviceName: id + ".credentials")
        connection.setCodeSigningRequirement(requirement)
        connection.remoteObjectInterface = NSXPCInterface(with: CredentialAccess.self)
        connection.resume()
        defer { connection.invalidate() }
        var status = errSecNotAvailable
        var result: Data?
        let proxy = connection.synchronousRemoteObjectProxyWithErrorHandler { _ in }
        (proxy as? CredentialAccess)?.access(key.providerId + ":" + key.name, operation: operation,
                                            data: data, interactive: interactive) { code, value in
            status = code
            result = value
        }
        if status == errSecItemNotFound && operation != "save" { return nil }
        guard status == errSecSuccess else { throw KeychainCredentialStoreError.unexpectedStatus(status) }
        return result
    }
}
