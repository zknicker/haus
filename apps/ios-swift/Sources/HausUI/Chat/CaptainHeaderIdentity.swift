import SwiftUI

/// A Captain chat's identity in the floating header, after ChatGPT's agent chat: the Captain's
/// mark centered on top, and its name on a small glass capsule overlapping the mark's foot.
/// The mark is as tall as a chrome circle, so the circles beside it center on it
/// (`ChromeHeaderLayout.Sides.top`).
struct CaptainHeaderIdentity<Title: View>: View {
    static var markSide: CGFloat { GlassChromeButton.diameter }
    /// How far the name's capsule rides up over the mark.
    static var capsuleOverlap: CGFloat { 10 }

    let agent: AgentPresentation
    @ViewBuilder let title: () -> Title

    var body: some View {
        VStack(spacing: -Self.capsuleOverlap) {
            CaptainAvatarMark(name: agent.name, url: agent.avatarURL, side: Self.markSide)
            title()
                .padding(.horizontal, 10)
                .padding(.vertical, 3)
                .glassEffect(.regular, in: .capsule)
        }
    }
}
