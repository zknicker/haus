import AppKit
import Metal

@MainActor enum Raster {
    private struct Symbol: Hashable {
        let name: String
        let size: CGFloat
        let ink: NSColor
    }

    // Keep the configured vector image. AppKit still fits it to each backing scale
    // and fractional origin. Bound the variants retained across themes and sizes.
    private static var symbols: [Symbol: NSImage] = [:]

    static func symbol(_ name: String, size: CGFloat, ink: NSColor) -> NSImage {
        let key = Symbol(name: name, size: size, ink: ink)
        if let image = symbols[key] { return image }
        let config = NSImage.SymbolConfiguration(pointSize: size, weight: .regular)
            .applying(.init(paletteColors: [ink]))
        guard let image = KitGlyph.symbol(name, size: size, ink: ink)
            ?? NSImage(systemSymbolName: name, accessibilityDescription: nil)?
            .withSymbolConfiguration(config) else { preconditionFailure(name) }
        if symbols.count >= 256 { symbols.removeAll(keepingCapacity: true) }
        symbols[key] = image
        return image
    }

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
        let page = texture.buffer
        let context = CGContext(
            data: page?.contents(), width: w, height: h, bitsPerComponent: 8,
            bytesPerRow: page == nil ? w * 4 : texture.bufferBytesPerRow,
            space: Renderer.colorSpace, bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!
        context.translateBy(x: 0, y: CGFloat(h))
        context.scaleBy(x: CGFloat(w) / bounds.width, y: -CGFloat(h) / bounds.height)
        context.translateBy(x: -bounds.minX, y: -bounds.minY)
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: true)
        scene.drawContent(in: context, hidden: hidden, highlighted: highlighted, included: included)
        guard page == nil else { return }
        texture.replace(
            region: MTLRegionMake2D(0, 0, w, h), mipmapLevel: 0, withBytes: context.data!,
            bytesPerRow: w * 4)
    }

    // The Haus attachment mark is one continuous stroke with three semicircular bends.
    static func drawAttachment(in box: CGRect, side: CGFloat) {
        let radius = side / 5.5
        let unit = radius / sqrt(2)
        func point(_ x: CGFloat, _ y: CGFloat) -> CGPoint {
            CGPoint(x: box.midX + unit*x, y: box.midY + unit*y)
        }
        let path = NSBezierPath()
        path.lineWidth = side / 16
        path.lineCapStyle = .round
        path.move(to: point(-2, 0))
        path.appendArc(withCenter: point(-1.5, -1.5), radius: radius, startAngle: 135, endAngle: 315)
        path.appendArc(withCenter: point(1.5, 1.5), radius: radius, startAngle: -45, endAngle: 135)
        path.appendArc(withCenter: point(0, 0.75), radius: radius*0.625, startAngle: 135, endAngle: 315)
        path.line(to: point(1.25, 0.75))
        path.stroke()
    }

    static func drawLabel(
        _ text: String, in rect: CGRect, font: NSFont, ink: NSColor, align: NSTextAlignment = .left, fade: Bool = false
    ) {
        if fade, (text as NSString).size(withAttributes: [.font: font]).width > rect.width,
            let context = NSGraphicsContext.current?.cgContext {
            context.saveGState()
            context.clip(to: rect)
            context.beginTransparencyLayer(auxiliaryInfo: nil)
            drawLabel(text, in: CGRect(x: rect.minX, y: rect.minY, width: rect.width + 64, height: rect.height),
                      font: font, ink: ink)
            let mask = CGGradient(colorSpace: CGColorSpaceCreateDeviceGray(), colorComponents: [1, 1, 1, 0], locations: nil, count: 2)!
            context.setBlendMode(.destinationIn)
            context.drawLinearGradient(mask, start: CGPoint(x: rect.maxX - 18, y: rect.midY),
                                       end: CGPoint(x: rect.maxX - 1, y: rect.midY),
                                       options: [.drawsBeforeStartLocation, .drawsAfterEndLocation])
            context.endTransparencyLayer()
            context.restoreGState()
            return
        }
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
                    // A checkbox's appearance starts at its mark but also draws adjacent labels.
                    let end = min(items.count, index + 1 + Int(cmd.value))
                    let box = items[(index + 1)..<end].reduce(rect) { $0.union($1.bounds) }
                    context.beginTransparencyLayer(in: box.insetBy(dx: -3, dy: -3), auxiliaryInfo: nil)
                    disabledEnd = end
                }
            case .swatch, .colorArea, .hue:
                Raster.drawSpectrum(cmd, in: context)
            case .composerReply:
                let edge: CGFloat = scene.light == 0 ? 2 : 0.5
                let box = rect.insetBy(dx: edge/2, dy: edge/2)
                let path = KitCorners.path(box, radius: CGFloat(cmd.radius) - edge/2, join: .below)
                palette[scene.light == 0 ? .base : .surface].setFill()
                path.fill()
                palette[scene.light == 0 ? .surface : .field_border].setStroke()
                path.lineWidth = edge
                path.stroke()
                let title = cmd.title + " "
                let start = rect.minX + 4 * KitMetrics.spacing + edge
                let width = ceil((title as NSString).size(withAttributes: [.font: fonts[7]]).width)
                let label = CGRect(x: start, y: rect.minY, width: width, height: rect.height)
                Raster.drawLabel(title, in: label, font: fonts[7], ink: palette[.muted])
                let author = CGRect(x: label.maxX, y: rect.minY, width: max(0, rect.maxX - label.maxX - 46), height: rect.height)
                Raster.drawLabel(scene.text(cmd), in: author, font: .systemFont(ofSize: fonts[7].pointSize, weight: .semibold), ink: palette[.text])
            case .composer:
                let inset: CGFloat = scene.highContrast ? 0.5 : 0.25
                let path = KitCorners.path(rect.insetBy(dx: inset, dy: inset), radius: CGFloat(cmd.radius) - inset,
                                           round: cmd.curve == 1, join: cmd.selected == 1 ? .above : .none)
                palette[.surface].setFill()
                path.fill()
                palette[scene.composerEdge(cmd)].setStroke()
                path.lineWidth = 2 * inset
                path.stroke()
            case .card:
                let shape = KitCorners.path(rect, radius: CGFloat(cmd.radius), round: cmd.curve == 1)
                NSGraphicsContext.saveGraphicsState()
                let shadow = NSShadow()
                shadow.shadowOffset = CGSize(width: 0, height: -1)
                let shell = cmd.ink == Theme.Ink.workspace.rawValue
                let tab = cmd.ink == Theme.Ink.active_tab.rawValue
                shadow.shadowBlurRadius = tab ? 2 : 3
                let opacity: CGFloat = shell ? (scene.light == 0 ? 0.3 : 0.04) : 0.065
                shadow.shadowColor = NSColor.black.withAlphaComponent(opacity)
                shadow.set()
                shape.fill()
                NSGraphicsContext.restoreGraphicsState()
                palette[shell ? .card_edge : tab ? .tab_edge : .outline].setStroke()
                shape.lineWidth = scene.highContrast || shell ? 1 : 0.5
                shape.stroke()
            case .scrollShadow:
                Raster.drawScrollShadow(cmd, color: ink, in: context)
            case .sticker:
                // A modal occludes the live sticker views. Draw their resting faces beneath it.
                if overlay > 0 || scene.stickerViews.isEmpty {
                    context.saveGState()
                    context.translateBy(x: rect.midX, y: rect.midY)
                    context.rotate(by: (cmd.value.isMultiple(of: 2) ? -8 : 8) * .pi / 180)
                    StickerFace.draw(StickerFace.image(cmd.title, edge: palette[.reaction_diecut]))
                    context.restoreGState()
                }
            case .photo:
                guard let image = scene.photo(cmd) else { preconditionFailure(cmd.title) }
                NSGraphicsContext.saveGraphicsState()
                let r = CGFloat(cmd.radius)
                KitCorners.path(rect, radius: r, round: cmd.curve == 1).addClip()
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
                let path = KitCorners.path(rect, radius: r, round: cmd.curve == 1)
                path.lineWidth = scene.highContrast ? 1.5 : 1
                if cmd.type == .fill { path.fill() } else { path.stroke() }
            case .percent where cmd.option == 7:  // Style.Detail
                Raster.drawLabel("\(cmd.value)%", in: rect, font: fonts[Int(cmd.option)], ink: ink, align: .right)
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
                    align: align[Int(cmd.type == .value ? cmd.selected : cmd.value)], fade: cmd.option == 9 || cmd.option == 10)
            case .attachmentMark:
                Raster.drawAttachment(in: rect, side: CGFloat(cmd.radius))
            case .symbol:
                let image = Raster.symbol(cmd.title, size: CGFloat(cmd.radius), ink: ink)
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
                .disclosureBody, .composerFiles, .splitRange:
                continue
            }
        }
        if disabledEnd != nil {
            context.endTransparencyLayer()
            context.restoreGState()
        }
    }
}
