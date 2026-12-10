import SwiftUI

/// The composer's geometry: the glass pill and card on a phone, or the dense
/// flat surface at regular width (a 44 pt resting capsule, ×5 corners expanded, 12 pt in from
/// the pane, text 12 pt in from the card).
struct ComposerMetrics: Equatable {
    let sideMargin: CGFloat
    let horizontalInset: CGFloat
    let verticalInset: CGFloat
    let expandedTextTopInset: CGFloat
    let expandedCornerRadius: CGFloat
    let rowSpacing: CGFloat
    let fieldInset: CGFloat
    let fieldGap: CGFloat
    let isFlat: Bool

    static let regular = ComposerMetrics(
        sideMargin: ComposerSurfaceMetrics.sideMargin,
        horizontalInset: ComposerSurfaceMetrics.controlInset,
        verticalInset: ComposerSurfaceMetrics.controlInset,
        expandedTextTopInset: ComposerSurfaceMetrics.expandedTextTopInset,
        expandedCornerRadius: ComposerSurfaceMetrics.expandedCornerRadius,
        rowSpacing: ComposerControlLayout.expandedRowSpacing,
        fieldInset: ComposerControlLayout.expandedFieldInset,
        fieldGap: ComposerControlLayout.compactFieldGap,
        isFlat: false
    )

    static let dense = ComposerMetrics(
        sideMargin: HausDensity.composerSideMargin,
        horizontalInset: 4,
        verticalInset: 0,
        expandedTextTopInset: 10,
        expandedCornerRadius: HausRadius.expandedComposer,
        rowSpacing: 0,
        fieldInset: 8,
        fieldGap: 2,
        isFlat: true
    )

    static func of(isDense: Bool) -> Self {
        isDense ? .dense : .regular
    }
}

/// The dense composer's surface: the elevated card at 96% over the canvas,
/// with a hairline edge and a soft shadow, so no transcript text reads
/// through it.
struct ComposerFlatSurface: ViewModifier {
    let cornerRadius: CGFloat
    var opacity = HausDensity.composerOpacity
    /// On a glass sheet: the system's raised fill, white in light and lighter
    /// than the sheet in dark, with the hairline and no shadow.
    var isRaised = false

    func body(content: Content) -> some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        content
            .background {
                if isRaised {
                    shape.fill(Self.raisedFill)
                } else {
                    shape
                        .fill(HausPlatformColor.canvas)
                        .overlay { shape.fill(HausPlatformColor.card.opacity(opacity)) }
                        .shadow(color: .black.opacity(0.06), radius: 5, y: 2)
                }
            }
            .overlay { shape.strokeBorder(HausPlatformColor.separator, lineWidth: 0.5).allowsHitTesting(false) }
    }

    #if os(iOS)
    static let raisedFill = Color(uiColor: .tertiarySystemBackground)
    #else
    static let raisedFill = HausPlatformColor.card
    #endif
}

extension View {
    @ViewBuilder
    func composerSurface(
        cornerRadius: CGFloat,
        isFlat: Bool,
        opacity: Double = HausDensity.composerOpacity,
        isRaised: Bool = false
    ) -> some View {
        if isFlat || isRaised {
            modifier(ComposerFlatSurface(cornerRadius: cornerRadius, opacity: opacity, isRaised: isRaised))
        } else {
            composerGlassSurface(cornerRadius: cornerRadius)
        }
    }

    /// The transcript's 28 pt fade under the dense composer: rows dissolve
    /// into the canvas before they pass behind it, and the canvas runs on to
    /// the screen's bottom edge.
    @ViewBuilder
    func composerScrim(isDense: Bool) -> some View {
        if isDense {
            background(alignment: .top) {
                VStack(spacing: 0) {
                    LinearGradient(
                        colors: [HausPlatformColor.canvas.opacity(0), HausPlatformColor.canvas],
                        startPoint: .top,
                        endPoint: .bottom
                    )
                    .frame(height: HausDensity.transcriptScrim)
                    HausPlatformColor.canvas
                }
                .padding(.top, -HausDensity.transcriptScrim)
                .ignoresSafeArea(edges: .bottom)
                .allowsHitTesting(false)
                .accessibilityHidden(true)
            }
        } else {
            self
        }
    }
}

extension EnvironmentValues {
    /// The composer draws the opaque card instead of glass, for a host that is
    /// glass itself, such as the Ask anything sheet.
    @Entry public var composerIsOpaque = false
}
