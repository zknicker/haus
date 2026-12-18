import AppKit

extension GalleryConversation: KitMessageHost {
    var gallery: GalleryView? { superview as? GalleryView }
    var messageScroll: KitMessageScrollView { scroll }
    var messageScope: String? { String(generation) }
    var messageLight: Int32 { gallery?.scene.light ?? 0 }
    var motionAllowed: Bool { gallery?.motionAllowed == true }
    var followsIncoming: Bool {
        scroll.followsEnd && !actions.modal && !views.values.contains { $0.body.selectedRange().length > 0 }
    }

    func messageID(at point: CGPoint) -> String? {
        views.values.first { $0.bubble.contains(point) }.map { String($0.row.id) }
    }

    func messageTarget(_ id: String) -> KitMessageTarget? {
        guard let key = Int(id), let view = views[key] else { return nil }
        return KitMessageTarget(box: view.bubble, fullBounds: view.frame, text: view.row.text,
                                reactions: Set(view.reactions), writable: true)
    }

    func includeActions(in children: inout [Any]) {
        if actions.modal { children = [actions]; return }
        children.append(self)
        if !actions.isHidden { children.append(actions) }
    }

    func scheduleCopyMotion() { gallery?.scheduleFrame() }
    func messageMenuChanged() { gallery?.updateAccessibility() }

    func restoreMessageFocus(_ control: NSUserInterfaceItemIdentifier?) {
        if let id = actions.messageID.flatMap(Int.init), let view = views[id] {
            window?.makeFirstResponder(view.body)
        } else { gallery?.focusComposer() }
    }

    func reply(to id: String) {
        guard let key = Int(id), let view = views[key], let gallery else { return }
        pendingReply = key
        gallery.scene.send(.reply, view.row.author == nil ? 2 : 1)
        gallery.focusComposer()
    }

    func react(to id: String, emoji: String) {
        guard let key = Int(id), let view = views[key] else { return }
        let focused = view.pile?.stickers.contains { window?.firstResponder === $0 } == true
        update(instant: true) {
            view.toggle(emoji, in: self)
        }
        if focused { window?.makeFirstResponder(view.pile?.stickers.first ?? view.body as NSView) }
        gallery?.updateAccessibility()
    }

    func animate(_ face: KitSticker) {
        guard !moving.contains(face) else { return }
        moving.append(face)
        gallery?.scheduleFrame()
    }

    func advanceStickers(by delta: CGFloat) {
        for face in moving { face.advance(by: delta) }
        moving.removeAll { !$0.animating || !$0.isDescendant(of: self) }
    }

    func enterTranscript(from control: Command?, backwards: Bool) -> Bool {
        guard control?.action == (backwards ? .edit : .trigger),
            let row = rows.reversed().compactMap({ views[$0.id] }).first(where: { !$0.body.visibleRect.isEmpty })
        else { return false }
        return window?.makeFirstResponder(row.body) == true
    }

    func moveMessage(_ id: Int, by step: Int) {
        guard let index = rows.firstIndex(where: { $0.id == id }), rows.indices.contains(index + step),
            let next = views[rows[index + step].id] else { return }
        actions.close()
        next.scrollToVisible(next.bounds)
        window?.makeFirstResponder(next.body)
    }

    func reveal(_ id: Int) {
        guard let row = views[id] else { return }
        scroll.restoreTop(row.frame.midY - scroll.contentSize.height / 2)
        window?.makeFirstResponder(row.body)
    }
}

extension GalleryView {
    func focusComposer() { focus(scene.controls.first { $0.action == .edit }) }
}
