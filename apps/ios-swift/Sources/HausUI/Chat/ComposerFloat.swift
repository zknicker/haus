import SwiftUI

/// The composer floats over the transcript. Its safe-area inset reserves the
/// resting pill; the height a draft grows the card by rises over the rows
/// instead of lifting them. The card marks its top and its resting top with
/// alignment guides (`floatsCardGrowth`), so the reservation is settled in
/// the same layout pass as the card's height.
/// A composer taller than its room is offered the room, and the mention card,
/// its one flexible part, shrinks.
struct ComposerFloat: Layout {
    func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
        guard let composer = subviews.first else { return .zero }
        let fitted = Self.composerProposal(composer, width: proposal.width, room: proposal.height)
        let size = composer.sizeThatFits(fitted)
        let dimensions = composer.dimensions(in: fitted)
        let height = Self.reservedHeight(
            height: size.height,
            cardTop: dimensions[.composerCardTop],
            restingTop: dimensions[.composerRestingTop]
        )
        return CGSize(width: size.width, height: height)
    }

    func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
        guard let composer = subviews.first else { return }
        composer.place(
            at: CGPoint(x: bounds.minX, y: bounds.maxY),
            anchor: .bottomLeading,
            proposal: Self.composerProposal(composer, width: bounds.width, room: proposal.height)
        )
    }

    private static func composerProposal(_ composer: LayoutSubview, width: CGFloat?, room: CGFloat?) -> ProposedViewSize {
        let natural = composer.sizeThatFits(ProposedViewSize(width: width, height: nil)).height
        return ProposedViewSize(width: width, height: fittedHeight(natural: natural, room: room))
    }

    static func fittedHeight(natural: CGFloat, room: CGFloat?) -> CGFloat? {
        guard let room, room.isFinite, natural > room else { return nil }
        return max(0, room)
    }

    static func overhang(cardHeight: CGFloat, restingHeight: CGFloat) -> CGFloat {
        max(0, cardHeight - restingHeight)
    }

    static func reservedHeight(height: CGFloat, cardTop: CGFloat, restingTop: CGFloat) -> CGFloat {
        max(0, height - max(0, restingTop - cardTop))
    }
}

/// How far the composer's card stands above the pill its inset reserves.
/// What floats on the transcript over the composer (the jumps) rides that
/// much higher, so a growing draft never covers it, and stays away while the
/// reader types, so it never sits on the rows they are answering. A
/// conversation screen owns one and hands it to its composer and its
/// transcript.
@MainActor
@Observable
public final class ComposerOverhang {
    public var height: CGFloat = 0
    public var isTyping = false

    public init() {}
}

extension EnvironmentValues {
    @Entry public var composerOverhang: ComposerOverhang? = nil
}

extension View {
    func floatsCardGrowth(restingHeight: CGFloat) -> some View {
        alignmentGuide(.composerCardTop) { _ in 0 }
            .alignmentGuide(.composerRestingTop) { dimensions in
                ComposerFloat.overhang(cardHeight: dimensions.height, restingHeight: restingHeight)
            }
    }
}

extension VerticalAlignment {
    private enum ComposerCardTop: AlignmentID {
        static func defaultValue(in context: ViewDimensions) -> CGFloat { context[.top] }
    }

    private enum ComposerRestingTop: AlignmentID {
        static func defaultValue(in context: ViewDimensions) -> CGFloat { context[.top] }
    }

    static let composerCardTop = VerticalAlignment(ComposerCardTop.self)
    static let composerRestingTop = VerticalAlignment(ComposerRestingTop.self)
}
