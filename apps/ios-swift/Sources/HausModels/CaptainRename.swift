import Foundation

public struct CaptainHandleChange: Codable, Equatable, Sendable {
    public let from: String
    public let to: String

    public init(from: String, to: String) {
        self.from = from
        self.to = to
    }
}

public struct CaptainRename: Sendable {
    public let name: String
    public let handle: String
    private let previousName: String
    private let previousHandle: String

    public init(previousName: String, previousHandle: String, name: String, handle: String) {
        self.previousName = previousName
        self.previousHandle = previousHandle
        self.name = name.trimmingCharacters(in: .whitespacesAndNewlines)
        let trimmed = handle.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        self.handle = trimmed.hasPrefix("@") ? String(trimmed.dropFirst()) : trimmed
    }

    public var handleChange: CaptainHandleChange? {
        previousHandle == handle ? nil : CaptainHandleChange(from: previousHandle, to: handle)
    }

    public var changed: Bool { name != previousName || handleChange != nil }

    public var valid: Bool {
        guard (1...80).contains(name.utf16.count) else { return false }
        guard handleChange != nil else { return true }
        let reserved = ["agent", "agents", "all", "busy", "everyone", "haus", "here", "human", "humans", "idle", "system"]
        return !reserved.contains(handle) && handle.wholeMatch(of: /[a-z0-9][a-z0-9-]{1,30}/) != nil
    }

    public var message: String {
        let warning = handleChange == nil
            ? "Changing back sends another announcement."
            : "@\(previousHandle) will stop working and may be claimed by someone else. Drive moves to agents/\(handle)/."
        return "\(previousName) @\(previousHandle) → \(name) @\(handle)\n\n\(name) will announce the change in its Captain chat. \(warning)"
    }
}
