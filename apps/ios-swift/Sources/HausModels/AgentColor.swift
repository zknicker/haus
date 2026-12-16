/// One colour an Agent may wear (`agentColorPresets` in @haus/api): its name
/// above chat bubbles and the tint of a person's bubbles in its chat.
public struct AgentColorPreset: Hashable, Sendable {
    public let label: String
    /// `#rrggbb`, lowercase, as the wire carries it.
    public let hex: String

    public init(label: String, hex: String) {
        self.label = label
        self.hex = hex
    }
}

/// The colour an Agent shows, in the App's order
/// (`apps/website/src/features/agents/agent-color.ts`): the chosen `color`,
/// then the `avatarColor` the Server derived from its avatar, then a preset
/// hashed from the id. Custom colors use the same six-digit sRGB format.
public func resolveAgentColor(color: String?, avatarColor: String?, id: String) -> String {
    color.flatMap(captainHex) ?? avatarColor.flatMap(presetHex) ?? derivedAgentColor(id: id)
}

/// The preset an Agent with no chosen or avatar colour wears: FNV-1a over the
/// id's UTF-16 code units, as JavaScript's `charCodeAt` reads them, mod the
/// preset count.
public func derivedAgentColor(id: String) -> String {
    agentColorPresets[Int(agentColorHash(id) % UInt32(agentColorPresets.count))].hex
}

extension AgentSummary {
    /// `resolveAgentColor` for this Agent.
    public var resolvedColor: String {
        resolveAgentColor(color: color, avatarColor: avatarColor, id: id)
    }
}

func agentColorHash(_ id: String) -> UInt32 {
    id.utf16.reduce(UInt32(0x811C_9DC5)) { hash, unit in
        (hash ^ UInt32(unit)) &* 0x0100_0193
    }
}

public func captainHex(_ value: String) -> String? {
    guard value.utf8.count == 7, value.first == "#", value.dropFirst().allSatisfy({ $0.isASCII && $0.isHexDigit }) else { return nil }
    return value.lowercased()
}

private func presetHex(_ value: String) -> String? {
    let hex = value.lowercased()
    return agentColorPresets.contains { $0.hex == hex } ? hex : nil
}
