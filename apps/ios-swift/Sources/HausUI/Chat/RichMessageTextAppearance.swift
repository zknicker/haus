import SwiftUI

#if canImport(UIKit)
import UIKit
#elseif canImport(AppKit)
import AppKit
#endif

/// How one block sets its words before the author's own marks are applied: a
/// heading is heavier and a touch larger, a quote is muted, and a paragraph is
/// the body exactly as it has always been.
///
/// The weight travels as a raw value rather than a `PlatformFont.Weight` so the
/// whole description stays a plain, comparable value — the text view keeps the
/// last one it laid out and rebuilds only when it changes.
struct RichMessageTextAppearance: Equatable, Sendable {
    var scale: CGFloat = 1
    var weight: CGFloat?
    var isMuted = false
    /// The stream's body at regular width: 14.5 pt where the style sets 15.
    var isDense = false
    /// Set in the viewer's own bubble, whose fill picks the ink: an Agent
    /// reference reads in that ink rather than the accent, as desktop's
    /// self bubble maps `--accent-soft-foreground` to its foreground.
    var isOnBubbleInk = false
    /// What a code span's plate is filled with.
    var codeFill = TranscriptTint.codeFill

    static let body = RichMessageTextAppearance()
    static let denseScale = HausTextRole.denseChatBody.size / 15
    static let quote = RichMessageTextAppearance(isMuted: true)

    /// A heading in a chat message is a section label, not a title. The App
    /// sets them barely above its body text, so the phone does the same: one
    /// step of size for the top two levels, and weight for all of them.
    static func heading(level: Int) -> RichMessageTextAppearance {
        RichMessageTextAppearance(
            scale: level <= 1 ? 1.12 : (level == 2 ? 1.06 : 1),
            weight: PlatformFont.Weight.semibold.rawValue
        )
    }

    /// The block's own font: the text style's, resized and reweighted when this
    /// appearance asks for it.
    func font(base: PlatformFont) -> PlatformFont {
        let base = isDense ? Self.resized(base, by: Self.denseScale) : base
        guard scale != 1 || weight != nil else { return base }
        let size = isDense ? ((base.pointSize * scale) * 2).rounded() / 2 : (base.pointSize * scale).rounded()
        guard HausTypeface.isRegistered else {
            return PlatformFont.systemFont(
                ofSize: size,
                weight: weight.map { PlatformFont.Weight(rawValue: $0) } ?? .regular
            )
        }
        return HausTypeface(platformWeight: weight ?? 0).platformFont(size: size)
    }

    private static func resized(_ font: PlatformFont, by factor: CGFloat) -> PlatformFont {
        let size = font.pointSize * factor
        if let face = HausTypeface.face(of: font) { return face.platformFont(size: size) }
        #if canImport(UIKit)
        return font.withSize(size)
        #else
        return PlatformFont(descriptor: font.fontDescriptor, size: size) ?? font
        #endif
    }
}

extension RichInlineStyle {
    /// The face one run is set in: the block's own font with the author's marks
    /// applied. Code leaves the family behind for the system monospace at the
    /// same size, which is what keeps a span on the line it sits in.
    func font(base: PlatformFont) -> PlatformFont {
        if contains(.code) {
            return PlatformFont.monospacedSystemFont(
                ofSize: base.pointSize,
                weight: contains(.bold) ? .semibold : .regular
            )
        }
        if let face = HausTypeface.face(of: base) {
            let set = contains(.bold) ? face.bolder.platformFont(size: base.pointSize) : base
            return contains(.italic) ? HausTypeface.oblique(set) : set
        }
        var traits = base.fontDescriptor.symbolicTraits
        #if canImport(UIKit)
        if contains(.bold) { traits.insert(.traitBold) }
        if contains(.italic) { traits.insert(.traitItalic) }
        guard let descriptor = base.fontDescriptor.withSymbolicTraits(traits) else { return base }
        return PlatformFont(descriptor: descriptor, size: base.pointSize)
        #elseif canImport(AppKit)
        if contains(.bold) { traits.insert(.bold) }
        if contains(.italic) { traits.insert(.italic) }
        let descriptor = base.fontDescriptor.withSymbolicTraits(traits)
        return PlatformFont(descriptor: descriptor, size: base.pointSize) ?? base
        #endif
    }
}
