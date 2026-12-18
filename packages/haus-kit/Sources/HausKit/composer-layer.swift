import Metal

/// TextKit keeps the caret. The shell moves analytically, and each icon and
/// reply label is drawn once at its final resolution, then translated without scaling.
extension Renderer {
    func composerLayers(_ scene: any DisplayScene, palette: Palette, scale: CGFloat) -> [ControlMotion.Layer] {
        guard let first = composer.group.first, scene.items.indices.contains(first), scene.items[first].type == .composer else { return [] }
        let reply = composer.replyGroup
        if let i = reply.first, replyImage == nil {
            replyImage = sprite(scene, box: scene.items[i].bounds, scale: scale, commands: reply)
        }
        guard composer.active else { return [] }
        let shell = scene.items[first]
        let box = shell.bounds.insetBy(dx: -1, dy: -1)
        var fill = Quad.control(box, radius: shell.radius, color: controlColor(palette[.surface]), kind: -6)
        fill.params.y = composer.curve
        fill.params.z = shell.radius * (1 - composer.reply)
        var edge = fill
        edge.params.x = scene.highContrast ? -9 : -7
        edge.color = controlColor(palette[scene.composerEdge(shell)])
        var layers = [ControlMotion.Layer(draw: [fill, edge], foreground: nil)]
        if composer.reply > 0, let replyImage {
            let height = CGFloat(composer.replyHeight)
            let header = CGRect(x: shell.bounds.minX, y: shell.bounds.minY - height * CGFloat(composer.reply),
                                width: shell.bounds.width, height: height)
            var plate = Quad.control(header, kind: -8)
            plate.params.y = composer.reply
            layers.append(.init(draw: [plate], foreground: replyImage))
        }
        if let i = composer.fileGroup.first, composer.fileProgress > 0 {
            let row = scene.items[i].bounds
            if fileImage == nil { fileImage = sprite(scene, box: row, scale: scale, commands: composer.fileGroup) }
            if let fileImage {
                var tile = Quad.control(row.offsetBy(dx: 0, dy: composer.shellOffset), kind: -8)
                tile.params.y = composer.fileProgress
                layers.append(.init(draw: [tile], foreground: fileImage))
            }
        }
        for i in composer.group where scene.items[i].type == .controlAppearance {
            if let button = controls.restingButton(at: i, in: scene, palette: palette, device: device, scale: scale) {
                layers.append(button)
            }
        }
        return layers
    }

    private func sprite(_ scene: any DisplayScene, box: CGRect, scale: CGFloat, commands: Range<Int>) -> MTLTexture? {
        let desc = MTLTextureDescriptor.texture2DDescriptor(
            pixelFormat: .rgba8Unorm, width: Int(ceil(box.width * scale)), height: Int(ceil(box.height * scale)),
            mipmapped: false)
        desc.storageMode = .shared
        guard let texture = device.makeTexture(descriptor: desc) else { return nil }
        Raster.draw(scene, texture: texture, bounds: box, hidden: [], included: commands)
        return texture
    }
}
