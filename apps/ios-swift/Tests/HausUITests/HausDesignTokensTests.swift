import Testing
@testable import HausUI

/// The kit reads desktop's generated tokens; these pin what the phone draws
/// from them so a regeneration that moves a tier is a visible change.
@Suite("HausUI design tokens")
struct HausDesignTokensTests {
    @Test("Corner tiers come off desktop's radius")
    func radiusTiers() {
        #expect(HausRadius.base == 6)
        #expect(HausRadius.medium == 12)
        #expect(HausRadius.large == 18)
        #expect(HausRadius.expandedComposer == 30)
    }

    @Test("Rules are desktop's dividers: ink at 10% dark, black at 14% light")
    func rules() {
        #expect(HausTone.hairline == HausDesignTokens.separator)
        #expect(HausTone.hairline.dark.opacity == 0.102)
        #expect(HausTone.hairline.light == HausSwatch(0x000000, opacity: 0.141))
        #expect(HausTone.surfaceSeparator.dark.opacity == 0.078)
    }

    @Test("Dense type sits at desktop's exact sizes")
    func denseType() {
        #expect(HausTextRole.denseReading.size == 14)
        #expect(HausTextRole.denseChrome.size == 13)
        #expect(HausTextRole.denseMetadataRole.size == 12)
        #expect(HausTextRole.denseListSubtitle.size == HausDesignTokens.textSM)
    }

    @Test("An Agent tint draws its preset in both schemes")
    func agentTint() {
        let tint = AgentTint(hex: "#ea580c")
        #expect(tint.tone == HausTone(HausSwatch(0xEA580C)))
    }
}
