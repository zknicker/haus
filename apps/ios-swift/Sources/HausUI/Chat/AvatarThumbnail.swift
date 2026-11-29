#if canImport(UIKit)
import UIKit

extension AvatarImageCache {
    /// The avatar as a square PNG `pixelSide` pixels across, filled and
    /// centered, for a surface outside the app that cannot reach the network,
    /// such as a widget. Nil when the avatar does not load.
    public func pngThumbnail(for url: URL, pixelSide: CGFloat) async -> Data? {
        guard let image = await load(url: url), image.size.width > 0, image.size.height > 0 else { return nil }
        let format = UIGraphicsImageRendererFormat()
        format.scale = 1
        let side = CGSize(width: pixelSide, height: pixelSide)
        let fill = max(pixelSide / image.size.width, pixelSide / image.size.height)
        let drawn = CGSize(width: image.size.width * fill, height: image.size.height * fill)
        let origin = CGPoint(x: (pixelSide - drawn.width) / 2, y: (pixelSide - drawn.height) / 2)
        return UIGraphicsImageRenderer(size: side, format: format).pngData { _ in
            image.draw(in: CGRect(origin: origin, size: drawn))
        }
    }
}
#endif
