import SwiftUI

extension View {
    /// The Chat header as a top bar. At regular width it is the dense 48 pt
    /// band on a near-solid canvas with a hairline under it; elsewhere it is
    /// the floating `chromeBar` with its dissolve runway.
    @ViewBuilder
    func chatHeaderBar<Content: View>(isDense: Bool, @ViewBuilder content: () -> Content) -> some View {
        if isDense {
            safeAreaBar(edge: .top, spacing: 0) {
                content().background { DenseHeaderGround() }
            }
        } else {
            chromeBar(edge: .top, spacing: 0, content: content)
        }
    }
}

/// The dense band's ground: the canvas at 94% from the screen's top edge to
/// the band's hairline.
struct DenseHeaderGround: View {
    var body: some View {
        HausPlatformColor.canvas.opacity(HausDensity.headerOpacity)
            .background(.regularMaterial)
            .overlay(alignment: .bottom) {
                Rectangle()
                    .fill(HausPlatformColor.separator)
                    .frame(height: 0.5)
            }
            .ignoresSafeArea(edges: .top)
            .allowsHitTesting(false)
            .accessibilityHidden(true)
    }
}
