import SwiftUI

/// The detail beside a list with nothing selected: blank while the list
/// loads, then a quiet 28 pt ghost over one line saying what goes here, on
/// the canvas the list and every conversation share, in both appearances.
public struct EmptyDetail: View {
    private let hint: String?

    @ScaledMetric(relativeTo: .footnote) private var ghost = HausDensity.emptyGhost

    /// - Parameter hint: nil while the list is still loading.
    public init(hint: String?) {
        self.hint = hint
    }

    public var body: some View {
        ZStack {
            HausPlatformColor.canvas.ignoresSafeArea()
            if let hint {
                VStack(spacing: 10) {
                    HausGhost(fill: .solid, size: ghost)
                        .foregroundStyle(HausPlatformColor.faintInk.opacity(0.5))
                    Text(hint)
                        .hausFont(.denseListSubtitle)
                        .foregroundStyle(HausPlatformColor.faintInk)
                        .multilineTextAlignment(.center)
                }
                .padding(.horizontal, HausDensity.listInset)
                // Opening Search animates its tab's first layout; the hint
                // only ever fades.
                .transaction { $0.animation = nil }
                .transition(.opacity)
            }
        }
        .animation(.easeOut(duration: 0.2), value: hint)
    }
}
