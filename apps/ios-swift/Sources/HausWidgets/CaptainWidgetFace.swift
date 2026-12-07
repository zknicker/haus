import HausModels
import SwiftUI
import WidgetKit

/// A Captain's squircle portrait, with an optional activity disc as a badge at
/// its bottom-trailing corner.
///
/// Every rendering mode keeps the face readable. Full color draws the app's
/// own portrait, monogram, and disc colors. Tinted and clear desaturate the
/// portrait so it keeps its light and dark under the tint, swap the
/// monogram's gradient for a translucent plate, and put the disc on a white
/// plate in the accent. The Lock Screen's vibrant mode punches a dark disc
/// out of that plate.
struct CaptainWidgetFace: View {
    let captainID: String
    let name: String
    let image: UIImage?
    var status: TaskActivityStatus?
    let side: CGFloat

    @Environment(\.widgetRenderingMode) private var renderingMode

    var body: some View {
        portrait
            .frame(width: side, height: side)
            .clipShape(RoundedRectangle(cornerRadius: side * CaptainMarkGeometry.cornerRatio, style: .continuous))
            .overlay(alignment: .bottomTrailing) {
                if let status {
                    badge(status).offset(x: side * 0.14, y: side * 0.14)
                }
            }
            .accessibilityHidden(true)
    }

    @ViewBuilder
    private var portrait: some View {
        if let image {
            Image(uiImage: image)
                .resizable()
                .widgetAccentedRenderingMode(.accentedDesaturated)
                .scaledToFill()
        } else if renderingMode == .fullColor {
            CaptainMonogram(
                initial: CaptainMonogram.initial(of: name),
                tint: CaptainTint.color(for: captainID),
                fontSize: side * 0.46
            )
        } else {
            Color.primary.opacity(0.22).overlay {
                Text(CaptainMonogram.initial(of: name))
                    .font(HausFont.font(size: side * 0.46, weight: .semibold))
            }
        }
    }

    private func badge(_ status: TaskActivityStatus) -> some View {
        let plate = (side * 0.62).rounded()
        return Circle()
            .fill(renderingMode == .fullColor ? HausPlatformColor.card : Color.white)
            .frame(width: plate, height: plate)
            .overlay {
                disc(status, size: plate * 0.8)
            }
    }

    @ViewBuilder
    private func disc(_ status: TaskActivityStatus, size: CGFloat) -> some View {
        let disc = TaskActivityDisc(state: .active(status), size: size)
        switch renderingMode {
        case .accented: disc.widgetAccentable()
        case .vibrant: disc.brightness(-1)
        default: disc
        }
    }
}
