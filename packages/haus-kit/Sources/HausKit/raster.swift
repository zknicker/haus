import AppKit
import Metal

@MainActor enum Raster {
    static func draw(_ scene: any DisplayScene, texture: MTLTexture, hidden: IndexSet, highlighted: CGRect?) {
        draw(scene, texture: texture, bounds: CGRect(origin: .zero, size: scene.size), hidden: hidden,
            highlighted: highlighted)
    }

    static func draw(
        _ scene: any DisplayScene, texture: MTLTexture, bounds: CGRect, hidden: IndexSet,
        highlighted: CGRect? = nil, included: Range<Int>? = nil
    ) {
        let w = texture.width
        let h = texture.height
        let context = CGContext(
            data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: w * 4,
            space: Renderer.colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.translateBy(x: 0, y: CGFloat(h))
        context.scaleBy(x: CGFloat(w) / bounds.width, y: -CGFloat(h) / bounds.height)
        context.translateBy(x: -bounds.minX, y: -bounds.minY)
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: true)
        scene.drawContent(in: context, hidden: hidden, highlighted: highlighted, included: included)
        texture.replace(
            region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: context.data!,
            bytesPerRow: w * 4)
    }

    static func drawLabel(
        _ text: String, in rect: CGRect, font: NSFont, ink: NSColor, align: NSTextAlignment = .left
    ) {
        let paragraph = NSMutableParagraphStyle()
        paragraph.lineBreakMode = .byTruncatingTail
        paragraph.alignment = align
        let line = ceil(font.ascender - font.descender + font.leading)
        let bounds = CGRect(x: rect.minX, y: round(rect.midY - line / 2), width: rect.width, height: line + 3)
        (text as NSString).draw(
            in: bounds, withAttributes: [.font: font, .foregroundColor: ink, .paragraphStyle: paragraph])
    }
}

extension DisplayScene {
    public func drawContent(in context: CGContext, hidden: IndexSet = [], highlighted: CGRect? = nil,
                            included: Range<Int>? = nil) {
        let scene = self
        let palette = Palette(scene)
        let inks = palette.colors
        let fonts = palette.fonts
        let overlay = scene.items.lastIndex { $0.type == .modal } ?? 0
        var disabledEnd: Int?
        let items = scene.items
        for index in included ?? items.indices {
            if index == disabledEnd {
                context.endTransparencyLayer()
                context.restoreGState()
                disabledEnd = nil
            }
            if hidden.contains(index) { continue }
            let cmd = items[index]
            let rect = cmd.bounds
            let bright = cmd.ink == Theme.Ink.muted.rawValue && highlighted?.contains(rect) == true
            let ink = bright ? palette[.text] : inks[Int(cmd.ink)]
            ink.set()
            switch cmd.type {
            case .controlAppearance:
                if cmd.selected & 1 != 0 && cmd.value > 0 {
                    context.saveGState()
                    context.setAlpha(0.5)
                    context.beginTransparencyLayer(auxiliaryInfo: nil)
                    disabledEnd = index + 1 + Int(cmd.value)
                }
            case .swatch, .colorArea, .hue:
                Raster.drawSpectrum(cmd, in: context)
            case .card:
                let shape = NSBezierPath(
                    roundedRect: rect, xRadius: CGFloat(cmd.radius), yRadius: CGFloat(cmd.radius))
                NSGraphicsContext.saveGraphicsState()
                let shadow = NSShadow()
                shadow.shadowOffset = CGSize(width: 0, height: -1)
                shadow.shadowBlurRadius = 3
                shadow.shadowColor = NSColor.black.withAlphaComponent(0.065)
                shadow.set()
                shape.fill()
                NSGraphicsContext.restoreGraphicsState()
                palette[.outline].setStroke()
                shape.lineWidth = scene.highContrast ? 1 : 0.5
                shape.stroke()
            case .scrollShadow:
                Raster.drawScrollShadow(cmd, color: ink, in: context)
            case .sticker:
                KitSticker.draw(cmd.title, in: rect, index: Int(cmd.value))
            case .photo:
                guard let image = NSImage(named: cmd.title) else { preconditionFailure(cmd.title) }
                NSGraphicsContext.saveGraphicsState()
                let r = CGFloat(cmd.radius)
                NSBezierPath(roundedRect: rect, xRadius: r, yRadius: r).addClip()
                let side = min(image.size.width / rect.width, image.size.height / rect.height)
                let source = CGRect(
                    x: (image.size.width - rect.width * side) / 2,
                    y: (image.size.height - rect.height * side) / 2,
                    width: rect.width * side, height: rect.height * side)
                image.draw(
                    in: rect, from: source, operation: .sourceOver, fraction: 1, respectFlipped: true,
                    hints: nil)
                NSGraphicsContext.restoreGraphicsState()
            case .modal:
                NSColor.black.withAlphaComponent(0.42).setFill()
                rect.fill()
            case .fill, .stroke:
                let r = CGFloat(cmd.radius)
                let path = NSBezierPath(roundedRect: rect, xRadius: r, yRadius: r)
                path.lineWidth = scene.highContrast ? 1.5 : 1
                if cmd.type == .fill { path.fill() } else { path.stroke() }
            case .percent:
                let style = NSMutableParagraphStyle()
                style.alignment = .right
                ("\(cmd.value)%" as NSString).draw(
                    in: rect,
                    withAttributes: [.font: fonts[6], .foregroundColor: ink, .paragraphStyle: style])
            case .text, .value:
                let align: [NSTextAlignment] = [.left, .center, .right]
                Raster.drawLabel(
                    scene.text(cmd), in: rect, font: fonts[Int(cmd.option)], ink: ink,
                    align: align[Int(cmd.type == .value ? cmd.selected : cmd.value)])
            case .symbol:
                let config = NSImage.SymbolConfiguration(pointSize: CGFloat(cmd.radius), weight: .medium)
                    .applying(.init(paletteColors: [ink]))
                guard
                    let image = NSImage(systemSymbolName: cmd.title, accessibilityDescription: nil)?
                        .withSymbolConfiguration(config)
                else { preconditionFailure(cmd.title) }
                let fit = min(1, rect.width / image.size.width, rect.height / image.size.height)
                let w = image.size.width * fit
                let h = image.size.height * fit
                let b = CGRect(x: rect.midX - w / 2, y: rect.midY - h / 2, width: w, height: h)
                image.draw(
                    in: b, from: .zero, operation: .sourceOver, fraction: 1, respectFlipped: true, hints: nil)
            case .target
            where index < overlay && [.field, .editor, .search, .message].contains(cmd.semanticRole):
                let message = cmd.semanticRole == .message
                let font = fonts[cmd.semanticRole == .search ? 7 : 0]
                let color = message ? ink : palette[.muted]
                let pad: CGFloat = message ? (scene.controlFrame(cmd).type == .controlFrame ? 2 : 0) : 3
                (scene.text(cmd) as NSString).draw(
                    in: rect.insetBy(dx: 0, dy: pad), withAttributes: [.font: font, .foregroundColor: color])
            case .target, .shader, .menuItem, .disabled, .readout, .candidate, .initialText, .controlFrame, .reveal,
                .disclosureBody:
                continue
            }
        }
        if disabledEnd != nil {
            context.endTransparencyLayer()
            context.restoreGState()
        }
    }
}
