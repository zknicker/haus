import AppKit

extension Proof {
    func reviewStickers() throws {
        let reduce = scene.reduceMotion
        view.reviewStamps = true
        scene.setReduceMotion(false)
        defer {
            view.reviewStamps = false
            scene.setReduceMotion(reduce)
        }
        try open("AI chat")
        scene.send(.toggle)
        try choose(find("The unread badges are in."), "Add reaction")
        try press("Thumbs up")
        let target = try find("Thumbs up")
        guard let face = view.stickers[target.id], face.animating else {
            throw GalleryError.failed("New reaction did not stamp")
        }
        let crop = target.bounds.insetBy(dx: -82, dy: -82)
        var previous = 0
        for ms in [65, 338, 455, 1250] {
            face.advance(by: CGFloat(ms - previous) / 1000)
            try save("stamp-\(ms)", crop: crop)
            previous = ms
        }
        guard !face.animating else { throw GalleryError.failed("Reaction never settled") }
        scene.send(.theme)
        try save("stamp-light", crop: crop)
        scene.send(.theme)
        try click(target)
        guard view.stickers.isEmpty else { throw GalleryError.failed("Orphaned sticker") }
        scene.setReduceMotion(true)
        try choose(find("The unread badges are in."), "Add reaction")
        try press("Thumbs up")
        guard view.stickers[target.id]?.animating == false else { throw GalleryError.failed("Reduced motion") }
        scene.setReduceMotion(false)
        try checkPile()
    }

    private func checkPile() throws {
        try open("Emoji & reactions")
        let names = ["Party tada", "Heart", "Joy laugh"]
        for name in names { try press(name) }
        let row = scene.controls.filter(\.isSticker)
        guard row.map(\.title) == ["Thumbs up from Tiny"] + names,
            row[1].bounds.minX - row[0].bounds.minX == 19,
            view.elements[row[1].id]?.accessibilityLabel() == "Party tada from You"
        else { throw GalleryError.failed("Lost arrival order or actor identity") }
        let crop = row[0].bounds.insetBy(dx: -24, dy: -27).offsetBy(dx: 0, dy: -4)
        let pile = CGRect(x: crop.minX, y: crop.minY, width: 184, height: crop.height)
        for face in view.stickers.values { face.advance(by: 1.3) }
        try save("pile", crop: pile)
        try hover(row[0])
        let gap = CGPoint(x: row[0].bounds.maxX + 3, y: row[0].bounds.midY)
        view.mouseMoved(with: try pointer(.mouseMoved, at: view.convert(gap, to: nil)))
        let open = scene.controls.filter(\.isSticker)
        guard open[1].bounds.minX - open[0].bounds.minX == 30 else { throw GalleryError.failed("Fan closed over a gap") }
        try hover(open[1])
        view.updateStickerFocus()
        for face in view.stickers.values { face.advance(by: 0.4) }
        try save("pile-raised", crop: pile)
        try click(open[1])
        guard view.stickers[open[1].id] == nil else { throw GalleryError.failed("Removed sticker still visible") }
        try hover(try find("Smile"))
        guard scene.state.preview == 0 else { throw GalleryError.failed("Fan stayed open") }
        try press("Smile")
        try press("Smile")
        guard view.stickers.count == 3 else { throw GalleryError.failed("Interrupted stamp") }

        // A matching reaction lands beside Tiny's, underneath later slots once settled.
        try press("Thumbs up")
        let faces = scene.stickerViews
        for face in faces { face.advance(by: 0.065) }
        func paintOrder() -> [KitSticker] { view.subviews.compactMap { $0 as? KitSticker } }
        guard faces.count == 4, faces[1].stamping, paintOrder().last === faces[1]
        else { throw GalleryError.failed("Incoming reaction behind the pile") }
        try save("pile-stamp", crop: faces[1].frame.insetBy(dx: 60, dy: 60))
        for face in faces { face.advance(by: 0.65) }
        guard paintOrder() == faces else {
            throw GalleryError.failed("Landed reaction stayed on top")
        }
    }
}
