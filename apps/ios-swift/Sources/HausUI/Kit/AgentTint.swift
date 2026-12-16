import SwiftUI

/// An Agent's resolved colour (`resolveAgentColor`), as HausUI draws it: the
/// name ink above its bubbles and the tint of a person's bubbles in its chat.
/// Avatar and bubble fills stay exact. TranscriptTint adjusts the name ink.
public struct AgentTint: Hashable, Sendable {
    /// `#rrggbb`, chosen or automatic.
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
