@testable import HausUI
import SwiftUI
import Testing

@MainActor
struct ComposerFloatTests {
    @Test func aRestingPillHasNoOverhang() {
        #expect(ComposerFloat.overhang(cardHeight: 50, restingHeight: 50) == 0)
        #expect(ComposerFloat.overhang(cardHeight: 44, restingHeight: 50) == 0)
    }

    @Test func aGrownCardOverhangsByItsGrowth() {
        #expect(ComposerFloat.overhang(cardHeight: 138, restingHeight: 50) == 88)
    }

    @Test func theReservationLeavesOutTheOverhang() {
        #expect(ComposerFloat.reservedHeight(height: 192, cardTop: 24, restingTop: 112) == 104)
        #expect(ComposerFloat.reservedHeight(height: 104, cardTop: 24, restingTop: 24) == 104)
        #expect(ComposerFloat.reservedHeight(height: 40, cardTop: 0, restingTop: 90) == 0)
    }

    @Test func aComposerReservesTheSameHeightWhateverItsCardGrowsTo() {
        #expect(renderedHeight(cardHeight: 50) == 104)
        #expect(renderedHeight(cardHeight: 138) == 104)
        #expect(renderedHeight(cardHeight: 240) == 104)
    }

    @Test func aStackWithoutACardReservesItsWholeHeight() {
        let renderer = ImageRenderer(
            content: ComposerFloat {
                VStack(spacing: 0) {
                    Color.red.frame(height: 20)
                    Color.blue.frame(height: 138)
                }
            }
            .frame(width: 300)
        )
        #expect(renderer.cgImage?.height == 158)
    }

    @Test func aComposerTallerThanItsRoomShrinksItsFlexiblePartToFit() {
        let renderer = ImageRenderer(
            content: Proposing(height: 200) {
                ComposerFloat {
                    VStack(spacing: 0) {
                        Color.red.frame(minHeight: 0, idealHeight: 300, maxHeight: 300)
                        Color.blue.frame(height: 100)
                    }
                }
            }
            .frame(width: 300)
        )
        #expect(renderer.cgImage?.height == 200)
    }

    @Test func aComposerThatFitsKeepsItsOwnHeight() {
        #expect(ComposerFloat.fittedHeight(natural: 150, room: 200) == nil)
        #expect(ComposerFloat.fittedHeight(natural: 260, room: 200) == 200)
        #expect(ComposerFloat.fittedHeight(natural: 260, room: nil) == nil)
        #expect(ComposerFloat.fittedHeight(natural: 260, room: .infinity) == nil)
    }

    @Test func theComposerCardGrowingLeavesItsReservationAlone() throws {
        let resting = try #require(composerHeight(isPreparingAttachment: false, floats: true))
        let grown = try #require(composerHeight(isPreparingAttachment: true, floats: true))
        let restingNatural = try #require(composerHeight(isPreparingAttachment: false, floats: false))
        let grownNatural = try #require(composerHeight(isPreparingAttachment: true, floats: false))
        let cardPadding = 8
        #expect(grownNatural > restingNatural + cardPadding)
        #expect(resting == restingNatural)
        #expect(grown == resting + cardPadding)
    }

    private func composerHeight(isPreparingAttachment: Bool, floats: Bool) -> Int? {
        let interaction = ComposerInteraction()
        interaction.isPreparingAttachment = isPreparingAttachment
        let renderer = ImageRenderer(
            content: ComposerHost(interaction: interaction, floats: floats).frame(width: 390)
        )
        return renderer.cgImage?.height
    }

    private func renderedHeight(cardHeight: CGFloat) -> Int? {
        let renderer = ImageRenderer(
            content: ComposerFloat {
                VStack(spacing: 0) {
                    Color.red.frame(height: 20)
                    VStack(spacing: 8) {
                        Color.blue.frame(height: cardHeight)
                            .padding(.horizontal, 16)
                            .contentShape(.rect)
                            .background { Color.clear }
                            .floatsCardGrowth(restingHeight: 50)
                    }
                    .padding(.top, 4)
                    Color.green.frame(height: 30)
                }
            }
            .frame(width: 300)
        )
        return renderer.cgImage?.height
    }
}

/// Offers its one subview a fixed height and takes the size it answers, as the
/// chat's bottom safe-area inset offers the composer the screen.
private struct Proposing: Layout {
    let height: CGFloat

    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        subviews.first?.sizeThatFits(ProposedViewSize(width: proposal.width, height: height)) ?? .zero
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        subviews.first?.place(at: bounds.origin, proposal: ProposedViewSize(width: bounds.width, height: height))
    }
}

private struct ComposerHost: View {
    let interaction: ComposerInteraction
    let floats: Bool
    @State private var text = ""
    @FocusState private var isFocused: Bool

    var body: some View {
        if floats {
            ComposerFloat { composer }
        } else {
            composer
        }
    }

    private var composer: some View {
        MessageComposerView(
            text: $text,
            interaction: interaction,
            place: .task,
            isTextFocused: $isFocused,
            onSend: { _, _ in true }
        )
        .padding(.bottom, 34)
    }
}
