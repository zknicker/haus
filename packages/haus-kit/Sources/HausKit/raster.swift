import AppKit
import Metal

@MainActor enum Raster {
    static let dark = [
        0x09090b, 0x111114, 0x16161a, 0x232327, 0x313136, 0xfcfcfc, 0xa0a0a9, 0x0485f7, 0x10253d, 0xffffff,
        0x17c964, 0xdb3b3e, 0xf7b750, 0x72bbff,
    ]
    static let light = [
        0xffffff, 0xf6f6f8, 0xfafafc, 0xececf0, 0xdadade, 0x121216, 0x66666e, 0x006ccd, 0xe4f1ff, 0xffffff,
        0x09884b, 0xcb3039, 0xba6800, 0x006dcc,
    ]
    static let fonts: [NSFont] = [
        .systemFont(ofSize: 14), .systemFont(ofSize: 12, weight: .medium),
        .systemFont(ofSize: 13, weight: .medium),
        .systemFont(ofSize: 29, weight: .bold), .systemFont(ofSize: 16, weight: .semibold),
        .systemFont(ofSize: 19, weight: .semibold), .monospacedSystemFont(ofSize: 13, weight: .medium),
    ]

    static func draw(_ scene: any DisplayScene, texture: MTLTexture) {
        let w = texture.width
        let h = texture.height
        let context = CGContext(
            data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
            space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.translateBy(x: 0, y: CGFloat(h))
        context.scaleBy(x: CGFloat(w) / scene.size.width, y: -CGFloat(h) / scene.size.height)
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: true)
        let inks = (scene.light == 0 ? dark : light).map { rgb in
            NSColor(
                deviceRed: CGFloat(rgb >> 16) / 255, green: CGFloat(rgb >> 8 & 255) / 255,
                blue: CGFloat(rgb & 255) / 255, alpha: 1)
        }
        for cmd in scene.items {
            let rect = cmd.bounds
            let ink = inks[Int(cmd.ink)]
            ink.set()
            switch cmd.type {
            case .fill, .stroke:
                let r = CGFloat(cmd.radius)
                let path = NSBezierPath(roundedRect: rect, xRadius: r, yRadius: r)
                if cmd.type == .fill { path.fill() } else { path.stroke() }
            case .percent:
                let style = NSMutableParagraphStyle()
                style.alignment = .right
                ("\(cmd.value)%" as NSString).draw(
                    in: rect,
                    withAttributes: [.font: fonts[6], .foregroundColor: ink, .paragraphStyle: style])
            case .text, .value:
                let font = fonts[Int(cmd.option)]
                let paragraph = NSMutableParagraphStyle()
                paragraph.lineBreakMode = .byTruncatingTail
                paragraph.alignment = cmd.type == .value ? .left : [.left, .center, .right][Int(cmd.value)]
                let line = ceil(font.ascender - font.descender + font.leading)
                let b = CGRect(
                    x: rect.minX, y: round(rect.midY - line / 2), width: rect.width, height: line + 3)
                (scene.text(cmd) as NSString).draw(
                    in: b, withAttributes: [.font: font, .foregroundColor: ink, .paragraphStyle: paragraph])
            case .symbol:
                let config = NSImage.SymbolConfiguration(pointSize: CGFloat(cmd.radius), weight: .medium)
                    .applying(.init(paletteColors: [ink]))
                guard
                    let image = NSImage(systemSymbolName: cmd.title, accessibilityDescription: nil)?
                        .withSymbolConfiguration(config)
                else { preconditionFailure(cmd.title) }
                let b = CGRect(
                    x: round(rect.midX - image.size.width / 2), y: round(rect.midY - image.size.height / 2),
                    width: image.size.width, height: image.size.height)
                image.draw(
                    in: b, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
            case .target, .shader: continue
            }
        }
        texture.replace(
            region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: context.data!, bytesPerRow: w * 4)
    }
}
