import SwiftUI

/// One of the composer's 36pt controls: the bare plus, and the send circle.
/// At regular width send is a 28 pt circle and the plus an 18 pt glyph, each
/// in a 36 × 44 pt touch area.
struct ComposerCircleButton: View {
    let icon: HausIconName
    let style: ComposerCircleStyle
    let label: String
    let action: () -> Void

    @ScaledMetric(relativeTo: .body) private var diameter: CGFloat = 36
    @ScaledMetric(relativeTo: .body) private var glyphSize: CGFloat = 18
    @ScaledMetric(relativeTo: .subheadline) private var denseDiameter = HausDensity.sendButton
    @ScaledMetric(relativeTo: .subheadline) private var denseGlyphSize: CGFloat = 14
    @ScaledMetric(relativeTo: .subheadline) private var denseHitWidth = HausDensity.composerHeight - 8
    @ScaledMetric(relativeTo: .subheadline) private var denseHitHeight = HausDensity.composerHeight
    @Environment(\.isDenseDetail) private var isDense

    /// Explicit colors — not the hierarchical `.primary`/`.secondary` styles — so the glass
    /// vibrancy context cannot wash the circle out to grey.
    var body: some View {
        Button(action: action) {
            Circle()
                .fill(style.fill.color)
                .frame(width: isDense ? denseDiameter : diameter, height: isDense ? denseDiameter : diameter)
                .overlay {
                    HausIcon(icon, size: (isDense ? denseGlyphSize : glyphSize) * style.glyphScale, weight: 2.2)
                        .foregroundStyle(style.ink.color)
                }
                .compositingGroup()
                .frame(width: isDense ? denseHitWidth : nil, height: isDense ? denseHitHeight : nil)
                .contentShape(isDense ? AnyShape(.rect) : AnyShape(.circle))
        }
        .buttonStyle(.pressable)
        .animation(.easeOut(duration: 0.16), value: style)
        .accessibilityLabel(label)
    }
}

/// How a composer circle paints.
struct ComposerCircleStyle: Equatable {
    let fill: HausTone
    let ink: HausTone
    var glyphScale: CGFloat = 1

    /// No circle, and a larger glyph: the plus reads as a control by its place, as ChatGPT's does.
    static func plus(isEnabled: Bool) -> ComposerCircleStyle {
        ComposerCircleStyle(
            fill: HausTone(HausSwatch(0x000000, opacity: 0)),
            ink: isEnabled ? .ink : .faintInk,
            glyphScale: 22.0 / 18.0
        )
    }

    /// Accent with a white arrow when the draft can go; otherwise a visible muted circle.
    static func send(canSend: Bool) -> ComposerCircleStyle {
        canSend
            ? ComposerCircleStyle(fill: .accent, ink: HausTone(HausSwatch(0xFFFFFF)))
            : ComposerCircleStyle(fill: .strongFill, ink: .mutedInk)
    }
}
