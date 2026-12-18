import AppKit
import HausKit
import ImageIO

final class ImageViewerStage: NSScrollView {
    let picture = NSImageView()
    var changed: () -> Void = {}
    var dismiss: () -> Void = {}
    private var fitting = true
    private let pictureMask = CAShapeLayer()
    private var maskRadius: CGFloat = 0

    override init(frame: NSRect) {
        super.init(frame: frame)
        let clip = CenteredImageClip()
        clip.drawsBackground = false
        contentView = clip
        drawsBackground = false
        scrollerStyle = .overlay
        hasHorizontalScroller = true
        hasVerticalScroller = true
        autohidesScrollers = true
        allowsMagnification = true
        maxMagnification = 4
        usesPredominantAxisScrolling = false
        picture.imageScaling = .scaleAxesIndependently
        picture.wantsLayer = true
        picture.layer?.mask = pictureMask
        documentView = picture
    }

    required init?(coder: NSCoder) { nil }
    override var acceptsFirstResponder: Bool { false }

    func show(_ image: CGImage, at size: CGSize) {
        fitting = true
        picture.image = NSImage(cgImage: image, size: size)
        picture.frame = CGRect(origin: .zero, size: size)
        fitImage()
        updatePictureMask()
    }

    func clear() {
        fitting = true
        picture.image = nil
        picture.frame = .zero
        minMagnification = 1
        magnification = 1
        changed()
    }

    func fitImage() {
        let image = picture.frame.size
        let available = contentView.frame.size
        guard image.width > 0, image.height > 0, available.width > 0, available.height > 0 else { return }
        let fit = min(1, available.width / image.width, available.height / image.height)
        minMagnification = fit
        if fitting || magnification <= fit {
            fitting = true
            if magnification != fit { magnification = fit }
            let clip = contentView
            let center = CGPoint(x: picture.frame.midX - clip.bounds.width / 2, y: picture.frame.midY - clip.bounds.height / 2)
            clip.scroll(to: center)
            reflectScrolledClipView(clip)
        }
        changed()
    }

    func zoom(to scale: CGFloat) {
        fitting = scale <= minMagnification
        let visible = contentView.bounds
        setMagnification(scale, centeredAt: CGPoint(x: visible.midX, y: visible.midY))
        changed()
    }

    override func magnify(with event: NSEvent) {
        guard picture.image != nil else { return }
        super.magnify(with: event)
        fitting = magnification <= minMagnification
        changed()
    }

    override func reflectScrolledClipView(_ clipView: NSClipView) {
        super.reflectScrolledClipView(clipView)
        updatePictureMask()
        changed()
    }

    private func updatePictureMask() {
        let bounds = picture.bounds
        guard !bounds.isEmpty, magnification > 0 else { return }
        let radius = KitMetrics.radius * 0.75 / magnification
        guard pictureMask.frame != bounds || radius != maskRadius else { return }
        maskRadius = radius
        CATransaction.begin()
        CATransaction.setDisableActions(true)
        pictureMask.frame = bounds
        pictureMask.path = KitCorners.path(pictureMask.bounds, radius: radius).cgPath
        CATransaction.commit()
    }

    override func mouseDown(with event: NSEvent) {
        if !picture.bounds.contains(picture.convert(event.locationInWindow, from: nil)) { dismiss() }
    }
}

private final class CenteredImageClip: NSClipView {
    override func constrainBoundsRect(_ proposedBounds: NSRect) -> NSRect {
        var constrained = super.constrainBoundsRect(proposedBounds)
        guard let frame = documentView?.frame else { return constrained }
        if frame.width < constrained.width { constrained.origin.x = frame.midX - constrained.width / 2 }
        if frame.height < constrained.height { constrained.origin.y = frame.midY - constrained.height / 2 }
        return constrained
    }
}

@concurrent func viewerImage(_ url: URL) async throws -> (CGImage, CGSize) {
    let bytes = try Data(contentsOf: url, options: .mappedIfSafe)
    guard let source = CGImageSourceCreateWithData(bytes as CFData, nil),
        let info = CGImageSourceCopyPropertiesAtIndex(source, 0, nil) as? [CFString: Any],
        let width = info[kCGImagePropertyPixelWidth] as? Int, width > 0,
        let height = info[kCGImagePropertyPixelHeight] as? Int, height > 0
    else { throw CocoaError(.fileReadCorruptFile) }
    // Decode at native resolution up to a 128 MiB RGBA image, including wide panoramas.
    let pixels = Double(width) * Double(height)
    let scale = min(1, sqrt((128 * 1024 * 1024 / 4) / pixels))
    let image = try await thumbnail(bytes, side: max(1, Int(Double(max(width, height)) * scale)))
    let rotation = info[kCGImagePropertyOrientation] as? Int ?? 1
    return (image, (5...8).contains(rotation) ? CGSize(width: height, height: width) : CGSize(width: width, height: height))
}
