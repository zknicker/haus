import SwiftUI

/// The composer's glass shell.
///
/// The shell is `interactive()` system glass end to end: fill, rim, and the press-driven
/// bloom that brightens the fill and flexes the shape past its own bounds are all the system's.
/// Nothing may be overlaid on top of it — an overlay is a static layer and cannot travel with the
/// bloom, so it would double-draw the edge the moment the glass flexes under a touch.
struct ComposerGlassSurface: ViewModifier {
    let cornerRadius: CGFloat

    func body(content: Content) -> some View {
        // Untinted. A tint is what turns a glass composer into ChatGPT's flat grey slab, and
        // `.primary` in particular is the style glass vibrancy is most likely to wash out.
        content.glassEffect(.regular.interactive(), in: .rect(cornerRadius: cornerRadius))
    }
}

/// The corners the composer's glass family is cut with.
///
/// The input rounds harder as it expands. Anything else standing on the composer — the mention card
/// — takes the resting corner, one step inside the shell it rises from, so the two read as a pair
/// rather than as one shape repeated.
enum ComposerSurfaceMetrics {
    /// Capy's 47 pt resting composer.
    static let restingHeight: CGFloat = 47
    /// Half the resting pill, so it is a capsule. The live composer takes half its own scaled
    /// height (`MessageComposerView.surfaceCornerRadius`).
    static let restingCornerRadius = restingHeight / 2
    /// Desktop's ×5 squircle.
    static let expandedCornerRadius = HausRadius.expandedComposer
    /// The composer's side margin, resting and expanded alike.
    static let sideMargin: CGFloat = 16
    /// The inset of the 36pt controls inside the shell, pill and card alike.
    static let controlInset: CGFloat = (restingHeight - 36) / 2
    /// The draft's first line sits as far below the card's top edge as the text sits in from its
    /// side, so the focused card reads as one even frame around the text.
    static let expandedTextTopInset: CGFloat = 14

    /// The pill-to-card morph, desktop's `composer-layout-motion.ts`: one critically damped
    /// spring for the shell, the text and the controls together, and none under Reduce Motion.
    static func morph(reduceMotion: Bool) -> Animation? {
        reduceMotion ? nil : .spring(duration: 0.15, bounce: 0)
    }
}

extension View {
    func composerGlassSurface(cornerRadius: CGFloat) -> some View {
        modifier(ComposerGlassSurface(cornerRadius: cornerRadius))
    }
}
