import HausModels
import SwiftUI
import WidgetKit

/// A row's lead: the Captain's squircle portrait or the person's round one,
/// with the Task's activity disc as a badge at its bottom-trailing corner.
///
/// Every rendering mode keeps the face readable. Full color draws the app's
/// own portrait, monogram, and disc colors. Tinted and clear desaturate the
/// portrait so it keeps its light and dark under the tint, swap the
/// monogram's gradient for a translucent plate, and put the disc on a white
/// plate in the accent. The Lock Screen's vibrant mode punches a dark disc
/// out of that plate.
struct WidgetTaskFace: View {
    let lead: WidgetTaskLead
    let image: UIImage?
    var status: TaskActivityStatus?
    let side: CGFloat

    @Environment(\.widgetRenderingMode) private var renderingMode

    var body: some View {
        portrait
            .frame(width: side, height: side)
            .clipShape(shape)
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
        } else if lead.kind == .person {
            personGlyph
        } else if isFullColor {
            CaptainMonogram(
                initial: CaptainMonogram.initial(of: lead.name),
                tint: CaptainTint.color(for: lead.id),
                fontSize: side * 0.46
            )
        } else {
            Color.primary.opacity(0.22).overlay {
                Text(CaptainMonogram.initial(of: lead.name))
                    .font(HausFont.font(size: side * 0.46, weight: .semibold))
            }
        }
    }

    private var personGlyph: some View {
        (isFullColor ? Self.personGround : Color.primary.opacity(0.22))
            .overlay {
                Image(systemName: "person.fill")
                    .font(.system(size: side * 0.5))
                    .foregroundStyle(isFullColor ? Color.white : Color.primary)
            }
    }

    private var shape: AnyShape {
        switch lead.kind {
        case .captain: AnyShape(RoundedRectangle(cornerRadius: side * CaptainMarkGeometry.cornerRatio, style: .continuous))
        case .person: AnyShape(Circle())
        }
    }

    private func badge(_ status: TaskActivityStatus) -> some View {
        let plate = (side * 0.62).rounded()
        return Circle()
            .fill(isFullColor ? HausPlatformColor.card : Color.white)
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

    private var isFullColor: Bool {
        renderingMode == .fullColor
    }

    private static let personGround = Color(red: 0x52 / 255, green: 0x52 / 255, blue: 0x5B / 255)
}

/// The Haus ghost, the app's own silhouette with its eyes punched out.
struct WidgetGhost: View {
    let height: CGFloat

    var body: some View {
        WidgetGhostShape()
            .fill(style: FillStyle(eoFill: true))
            .frame(width: HausGhostPaths.width(forHeight: height), height: height)
            .widgetAccentable()
            .accessibilityHidden(true)
    }
}

private struct WidgetGhostShape: Shape {
    func path(in rect: CGRect) -> Path {
        HausGhostPaths.scaled(HausGhostPaths.silhouette, by: HausGhostPaths.scale(forHeight: rect.height))
    }
}
