import CoreGraphics
import HausModels
import ImageIO
import SwiftUI

/// A site's favicon, or the globe until one arrives and when there is none.
struct BrowserSiteIconView: View {
    let site: BrowserSite
    let load: @MainActor (BrowserSite) async -> Data?

    @State private var icon: SiteIconImage?
    @Environment(\.colorScheme) private var colorScheme

    private static let side = SettingsCardMetrics.iconSide

    var body: some View {
        Group {
            if let icon {
                if icon.contrast.inverts(in: colorScheme) {
                    image(icon).colorInvert()
                } else {
                    image(icon)
                }
            } else {
                HausIcon(.website, size: Self.side, weight: 1.6)
                    .foregroundStyle(HausPlatformColor.mutedInk)
            }
        }
        .accessibilityHidden(true)
        .task(id: site) {
            let data = await load(site)
            guard !Task.isCancelled else { return }
            icon = data.flatMap(SiteIconImage.init(data:))
        }
    }

    private func image(_ icon: SiteIconImage) -> some View {
        Image(decorative: icon.image, scale: 1)
            .resizable()
            .interpolation(.high)
            .scaledToFit()
            .frame(width: Self.side, height: Self.side)
    }
}

struct SiteIconImage {
    let image: CGImage
    let contrast: SiteIconContrast

    private static let maxPixelSize = 128

    /// Decodes the largest picture in the file; an `.ico` holds several.
    init?(data: Data) {
        guard let source = CGImageSourceCreateWithData(data as CFData, nil) else { return nil }
        let largest = (0..<CGImageSourceGetCount(source)).max { Self.width(source, $0) < Self.width(source, $1) }
        let options: [CFString: Any] = [
            kCGImageSourceCreateThumbnailFromImageAlways: true,
            kCGImageSourceThumbnailMaxPixelSize: Self.maxPixelSize,
        ]
        guard let largest,
              let image = CGImageSourceCreateThumbnailAtIndex(source, largest, options as CFDictionary)
        else { return nil }
        self.image = image
        contrast = SiteIconContrast(image)
    }

    private static func width(_ source: CGImageSource, _ index: Int) -> Int {
        let properties = CGImageSourceCopyPropertiesAtIndex(source, index, nil) as? [CFString: Any]
        return properties?[kCGImagePropertyPixelWidth] as? Int ?? 0
    }
}

/// Whether a one-tone transparent icon would vanish on a dark or light card.
/// The same rule as `iconContrast` in the web's `favicon.tsx`.
enum SiteIconContrast: Equatable {
    case asDrawn
    case invertsInDark
    case invertsInLight

    func inverts(in scheme: ColorScheme) -> Bool {
        switch self {
        case .asDrawn: false
        case .invertsInDark: scheme == .dark
        case .invertsInLight: scheme == .light
        }
    }

    init(_ image: CGImage) {
        self = Self.pixels(image).map(Self.init(rgba:)) ?? .asDrawn
    }

    /// - Parameter rgba: premultiplied pixels, four bytes each.
    init(rgba: [UInt8]) {
        var isTransparent = false
        var brightest = 0
        var darkest = 255
        for index in stride(from: 0, to: rgba.count, by: 4) {
            let alpha = Int(rgba[index + 3])
            guard alpha >= 128 else {
                isTransparent = true
                continue
            }
            for channel in rgba[index..<(index + 3)] {
                let value = min(255, Int(channel) * 255 / alpha)
                brightest = max(brightest, value)
                darkest = min(darkest, value)
            }
        }
        if !isTransparent || darkest > brightest || brightest - darkest > 48 {
            self = .asDrawn
        } else if brightest < 80 {
            self = .invertsInDark
        } else {
            self = darkest > 175 ? .invertsInLight : .asDrawn
        }
    }

    private static func pixels(_ image: CGImage) -> [UInt8]? {
        let side = 16
        guard let space = CGColorSpace(name: CGColorSpace.sRGB) else { return nil }
        var pixels = [UInt8](repeating: 0, count: side * side * 4)
        let drawn = pixels.withUnsafeMutableBytes { buffer in
            guard let context = CGContext(
                data: buffer.baseAddress,
                width: side,
                height: side,
                bitsPerComponent: 8,
                bytesPerRow: side * 4,
                space: space,
                bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue
            ) else { return false }
            context.draw(image, in: CGRect(x: 0, y: 0, width: side, height: side))
            return true
        }
        return drawn ? pixels : nil
    }
}
