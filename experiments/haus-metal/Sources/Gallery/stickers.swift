import AppKit

extension Command {
    var reactionLabel: String {
        isSticker && action == .react && control_key == 0 ? title + " from You" : title
    }
}

extension GalleryView {
    func liveControl(_ item: Command) -> Command? {
        item.isSticker ? scene.controls.first { $0.id == item.id } : item
    }

    func alignStickers() {
        let current = scene.state.reactions
        let fresh = scene.generation == stickerGeneration ? current & ~lastReactions : 0
        lastReactions = current
        let reset = scene.generation != stickerGeneration
        stickerGeneration = scene.generation
        let items = scene.items
        scene.stickerViews.removeAll(keepingCapacity: true)
        var next: [String: KitSticker] = [:]
        let animate = motionAllowed || (reviewStamps && scene.motionEnabled)
        lazy var palette = Palette(scene)
        for (i, item) in items.enumerated() where item.type == .sticker {
            guard items.indices.contains(i + 1), items[i + 1].isSticker else { continue }
            let target = items[i + 1]
            let face = (reset ? nil : stickers[target.id]) ?? KitSticker()
            face.identifier = .init(target.id)
            scene.stickerViews.append(face)
            face.configure(item.title, palette: palette, index: Int(item.value))
            if face.superview == nil { addSubview(face) }
            face.isHidden = scene.modal
            face.place(in: item.bounds, raised: scene.hover == target.id || scene.focusRing == target.id,
                       down: scene.pressed == target.id, animate: animate)
            if animate && target.control_key == 0 && fresh & (1 << target.value) != 0 {
                face.stamp(key: "gallery:\(item.title):viewer", palette: palette)
            }
            next[target.id] = face
        }
        for (id, old) in stickers where next[id] !== old { old.removeFromSuperview() }
        stickers = next
        updateStickerFocus()
    }

    func updateStickerFocus() {
        guard !stickers.isEmpty else { return }
        for target in scene.controls where target.isSticker {
            guard let face = stickers[target.id] else { continue }
            let raised = scene.hover == target.id || scene.focusRing == target.id
            face.place(in: target.bounds, raised: raised, down: scene.pressed == target.id,
                       animate: motionAllowed || (reviewStamps && scene.motionEnabled))
        }
        scheduleFrame()
    }

    // The entire fanned row stays open across the 6 pt gaps between buttons.
    func stickerUnderPointer(_ point: CGPoint) -> Command? {
        guard scene.state.preview < 0 else { return nil }
        let row = scene.controls.filter(\.isSticker)
        guard let first = row.first, let last = row.last,
              first.bounds.union(last.bounds).insetBy(dx: 0, dy: -2).contains(point) else { return nil }
        return first
    }
}
