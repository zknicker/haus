import SwiftUI

/// The mark every channel shares: the hash in a muted box.
public struct ChannelIconBox: View {
    public enum BoxShape: Sendable {
        case roundedRect
        case circle
    }

    private let size: CGFloat
    private let glyphSize: CGFloat
    private let shape: BoxShape

    @Environment(\.colorScheme) private var colorScheme

    public init(size: CGFloat, glyphSize: CGFloat? = nil, shape: BoxShape = .roundedRect) {
        self.size = size
        // The App pairs a 24pt box with a 16pt glyph.
        self.glyphSize = glyphSize ?? (size * 2 / 3).rounded()
        self.shape = shape
    }

    public var body: some View {
        HausIcon(.channel, size: glyphSize, weight: 2)
            .foregroundStyle(.secondary)
            .frame(width: size, height: size)
            .background(Self.mutedFill(colorScheme), in: boxShape)
            .accessibilityHidden(true)
    }

    /// The neutral box, shared with any mark that sits in a channel's column.
    /// It matches the App's neutral `default` token: a low-alpha wash of the
    /// foreground rather than a fixed grey.
    static func mutedFill(_ colorScheme: ColorScheme) -> Color {
        Color.primary.opacity(colorScheme == .dark ? 0.12 : 0.075)
    }

    private var boxShape: AnyShape {
        switch shape {
        case .circle:
            AnyShape(Circle())
        case .roundedRect:
            AnyShape(RoundedRectangle(cornerRadius: HausRadius.mark(side: size), style: .continuous))
        }
    }
}

/// Draws parsed unit-square hugeicons subpaths at the size the caller asked
/// for. Shared by the Project glyphs and the app icon set, which differ only in
/// which hugeicons family their geometry was generated from.
struct HugeiconGlyph: View {
    let subpaths: [HugeiconSubpath]

    var body: some View {
        GeometryReader { proxy in
            let scale = min(proxy.size.width, proxy.size.height)
            ZStack {
                ForEach(Array(subpaths.enumerated()), id: \.offset) { _, subpath in
                    let path = subpath.path.applying(
                        CGAffineTransform(scaleX: scale, y: scale)
                    )
                    if let stroke = subpath.stroke {
                        path.stroke(
                            style: StrokeStyle(
                                lineWidth: stroke.width * scale,
                                lineCap: stroke.cap,
                                lineJoin: stroke.join
                            )
                        )
                    } else {
                        path.fill(style: FillStyle(eoFill: subpath.evenOdd))
                    }
                }
            }
        }
    }
}

#Preview("Channel icons") {
    HStack(spacing: 16) {
        ChannelIconBox(size: 26)
        ChannelIconBox(size: 40)
        ChannelIconBox(size: 72, glyphSize: 34, shape: .circle)
    }
    .padding()
}
