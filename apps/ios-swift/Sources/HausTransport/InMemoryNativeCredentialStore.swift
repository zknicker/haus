/// A local development session that never reads or writes the user’s Keychain.
public actor InMemoryNativeCredentialStore: NativeCredentialStore {
    private var credentials: NativeAuthCredentials?
    private var revision: UInt64 = 0

    public init() {}

    public func load() -> NativeAuthCredentials? { credentials }
    public func advance(revision: UInt64) { self.revision = max(self.revision, revision) }
    public func save(_ credentials: NativeAuthCredentials, revision: UInt64) {
        if self.revision == revision { self.credentials = credentials }
    }
    public func clear(revision: UInt64) {
        if self.revision == revision { credentials = nil }
    }
}
