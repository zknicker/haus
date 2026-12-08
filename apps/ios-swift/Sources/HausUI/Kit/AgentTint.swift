import SwiftUI

/// An Agent's resolved colour (`resolveAgentColor`), as HausUI draws it: the
/// name ink above its bubbles and the tint of a person's bubbles in its chat.
/// The same value in both schemes; each preset clears 3:1 on either ground.
public struct AgentTint: Hashable, Sendable {
    /// `#rrggbb`, one of `agentColorPresets`.
    public let hex: String

    public init(hex: String) {
        self.hex = hex
    }

    var tone: HausTone {
        HausTone(HausSwatch(UInt32(hex.dropFirst(), radix: 16) ?? 0))
    }

    public var color: Color {
        tone.color
    }
}
