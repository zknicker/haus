import SwiftUI
import WidgetKit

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

/// The app icon's glassy, iridescent ghost, drawn still. Tinted and clear
/// Home Screens and the Lock Screen take the color away, so there it falls
/// back to the solid ghost.
struct WidgetGlassGhost: View {
    let height: CGFloat

    @Environment(\.widgetRenderingMode) private var renderingMode
    @Environment(\.colorScheme) private var colorScheme

    var body: some View {
        if renderingMode == .fullColor {
            Canvas { context, _ in
                HausGhostCanvas(
                    height: height,
                    ground: .of(colorScheme),
                    offsets: HausGhostDrift.offsets(atPhase: 0, tempo: .calm)
                )
                .draw(&context)
            }
            .frame(width: HausGhostPaths.width(forHeight: height), height: height)
            .accessibilityHidden(true)
        } else {
            WidgetGhost(height: height)
        }
    }
}

private struct WidgetGhostShape: Shape {
    func path(in rect: CGRect) -> Path {
        HausGhostPaths.scaled(HausGhostPaths.silhouette, by: HausGhostPaths.scale(forHeight: rect.height))
    }
}
