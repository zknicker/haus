import SwiftUI

/// A Project's chosen appearance as the Server stores it: `icon` is a curated
/// hugeicons export name (`RocketIcon`), `color` a palette preset id
/// (`violet`). Both null means a folder in a muted box.
public struct ProjectAppearance: Hashable, Sendable {
    public static let `default` = ProjectAppearance(icon: nil, color: nil)

    public let icon: String?
    public let color: String?

    public init(icon: String?, color: String?) {
        self.icon = icon
        self.color = color
    }
}

/// A Project's glyph in its colored box, the App's `ProjectIconBox`: the chosen
/// catalog glyph tinted with the preset's per-scheme value, sitting in the same
/// tint at the low alpha the App mixes for the box. A Project with no icon, an
/// unknown name, or a catalog that has not finished loading draws the folder,
/// so the box geometry never moves.
public struct ProjectIconBox: View {
    private let appearance: ProjectAppearance
    private let size: CGFloat

    @Environment(\.colorScheme) private var colorScheme

    public init(appearance: ProjectAppearance, size: CGFloat) {
        self.appearance = appearance
        self.size = size
    }

    public var body: some View {
        glyph
            .foregroundStyle(preset?.tint(colorScheme) ?? .secondary)
            .frame(width: size, height: size)
            .background(
                preset?.boxFill(colorScheme) ?? ChannelIconBox.mutedFill(colorScheme),
                in: RoundedRectangle(cornerRadius: HausRadius.mark(side: size), style: .continuous)
            )
            .accessibilityHidden(true)
            .task { ChannelIconCatalog.shared.load() }
    }

    @ViewBuilder
    private var glyph: some View {
        if let subpaths = ChannelIconCatalog.shared.subpaths(for: appearance.icon) {
            HugeiconGlyph(subpaths: subpaths)
                .frame(width: glyphSize, height: glyphSize)
        } else {
            HausIcon(.folder, size: glyphSize, weight: 2)
        }
    }

    private var glyphSize: CGFloat { (size * 2 / 3).rounded() }

    private var preset: ChannelColorPreset? {
        ChannelColorPalette.preset(for: appearance.color)
    }
}

#Preview("Project icons") {
    VStack(alignment: .leading, spacing: 16) {
        ForEach(["RocketIcon", "CompassIcon", "TruckIcon", "IrisScanIcon"], id: \.self) { icon in
            HStack(spacing: 12) {
                ProjectIconBox(appearance: ProjectAppearance(icon: icon, color: "amber"), size: 26)
                ProjectIconBox(appearance: ProjectAppearance(icon: icon, color: "violet"), size: 40)
                ProjectIconBox(appearance: ProjectAppearance(icon: icon, color: nil), size: 26)
                Text(icon).font(.subheadline)
            }
        }
        ProjectIconBox(appearance: .default, size: 40)
    }
    .padding()
}
