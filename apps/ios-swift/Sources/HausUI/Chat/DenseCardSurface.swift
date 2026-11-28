import SwiftUI

/// The ground of a card inside a dense conversation or pane, the desktop
/// App's nested surface: the card fill with an inset hairline, cut at the
/// small radius.
struct DenseCardSurface: View {
    var cornerRadius = HausDensity.radiusSmall

    var body: some View {
        let shape = RoundedRectangle(cornerRadius: cornerRadius, style: .continuous)
        shape
            .fill(HausPlatformColor.card)
            .overlay { shape.strokeBorder(HausPlatformColor.hairline, lineWidth: 0.5) }
    }
}
