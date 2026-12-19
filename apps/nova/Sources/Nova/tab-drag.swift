import AppKit
import NovaClient

/// Private, in-app drag source for one tab. The pasteboard carries only the tab's UUID, so
/// a drop on another Surface can ask this source's Surface to hand the tab over.
@MainActor final class TabDrag: NSObject, NSDraggingSource {
    static let type = NSPasteboard.PasteboardType("app.haus.nova.tab")
    // A dragging session does not retain its source.
    private static var current: TabDrag?

    let id: UUID
    weak var surface: Surface?

    private init(id: UUID, surface: Surface) {
        self.id = id
        self.surface = surface
    }

    static func begin(_ id: UUID, from surface: Surface, button: NSButton, event: NSEvent) {
        let item = NSPasteboardItem()
        item.setString(id.uuidString, forType: type)
        let dragging = NSDraggingItem(pasteboardWriter: item)
        dragging.setDraggingFrame(button.frame, contents: image(button.title, button.frame.size))
        let source = TabDrag(id: id, surface: surface)
        current = source
        surface.beginDraggingSession(with: [dragging], event: event, source: source)
            .animatesToStartingPositionsOnCancelOrFail = true
    }

    func draggingSession(_ session: NSDraggingSession, endedAt point: NSPoint, operation: NSDragOperation) {
        Self.current = nil
    }

    nonisolated func draggingSession(
        _ session: NSDraggingSession, sourceOperationMaskFor context: NSDraggingContext
    ) -> NSDragOperation {
        context == .withinApplication ? .move : []
    }

    private static func image(_ title: String, _ size: CGSize) -> NSImage {
        let label = title.hasPrefix("Tab ") ? String(title.dropFirst(4)) : title
        return NSImage(size: size, flipped: false) { rect in
            NSColor.controlBackgroundColor.withAlphaComponent(0.9).setFill()
            NSBezierPath(roundedRect: rect, xRadius: 8, yRadius: 8).fill()
            let attributes: [NSAttributedString.Key: Any] = [
                .font: NSFont.systemFont(ofSize: 13), .foregroundColor: NSColor.labelColor,
            ]
            let line = NSAttributedString(string: label, attributes: attributes)
            line.draw(in: rect.insetBy(dx: 12, dy: (rect.height - line.size().height) / 2))
            return true
        }
    }
}

extension Surface {
    func installTabOrder(_ tab: NSMenu) {
        tab.addItem(.separator())
        for (title, key, step) in [
            ("Move Tab Right", NSRightArrowFunctionKey, 1),
            ("Move Tab Left", NSLeftArrowFunctionKey, -1),
        ] {
            let item = tab.addItem(
                withTitle: title, action: #selector(performNavigation),
                keyEquivalent: String(UnicodeScalar(key)!))
            item.keyEquivalentModifierMask = [.command, .option, .shift]
            item.target = self
            let route: MenuRoute = { scene in
                let from = scene.tabs.active, to = from + step
                return scene.webFocused || !scene.tabs.pages.indices.contains(to) ? nil : .move(from: from, to: to)
            }
            item.representedObject = route
        }
    }

    func tabMenu(_ button: TargetButton) -> NSMenu? {
        guard scene.controls.indices.contains(button.tag) else { return nil }
        let control = scene.controls[button.tag]
        guard control.action == .selectTab || control.action == .closeTab else { return nil }
        let menu = NSMenu()
        menu.autoenablesItems = false
        let id = scene.tabs.pages[Int(control.value)].id
        for (title, action) in [("Move to new window", #selector(moveFromMenu)), ("Close tab", #selector(closeFromMenu))] {
            let item = menu.addItem(withTitle: title, action: action, keyEquivalent: "")
            item.representedObject = id
            item.target = self
            item.isEnabled = action == #selector(closeFromMenu)
                ? scene.canCloseMainTab : scene.tabs.pages.count > 1 && client.canDetach(id)
        }
        return menu
    }

    @objc private func moveFromMenu(_ item: NSMenuItem) {
        if let id = item.representedObject as? UUID { detach(id) }
    }

    @objc private func closeFromMenu(_ item: NSMenuItem) {
        guard let id = item.representedObject as? UUID,
            let index = scene.tabs.pages.firstIndex(where: { $0.id == id }) else { return }
        navigate(.close(index))
    }

    func registerTabDrops() { registerForDraggedTypes([TabDrag.type]) }

    /// Starts dragging a tab once the pointer leaves the click slop. Returns false for a click.
    func dragTab(from button: TargetButton, event: NSEvent) -> Bool {
        guard let window, scene.controls.indices.contains(button.tag) else { return false }
        let index = Int(scene.controls[button.tag].value)
        guard client.tabs.pages.indices.contains(index) else { return false }
        let id = client.tabs.pages[index].id
        while let next = window.nextEvent(
            matching: [.leftMouseUp, .leftMouseDragged], until: .distantFuture, inMode: .eventTracking,
            dequeue: false), next.type == .leftMouseDragged
        {
            _ = window.nextEvent(
                matching: .leftMouseDragged, until: .distantPast, inMode: .eventTracking, dequeue: true)
            let start = event.locationInWindow, point = next.locationInWindow
            if hypot(point.x - start.x, point.y - start.y) > 4 {
                TabDrag.begin(id, from: self, button: button, event: next)
                return true
            }
        }
        return false
    }

    override func draggingEntered(_ sender: any NSDraggingInfo) -> NSDragOperation {
        tabDrop(sender) == nil ? [] : .move
    }

    override func draggingUpdated(_ sender: any NSDraggingInfo) -> NSDragOperation {
        tabDrop(sender) == nil ? [] : .move
    }

    override func performDragOperation(_ sender: any NSDraggingInfo) -> Bool {
        guard let (drag, insertion) = tabDrop(sender), let source = drag.surface else { return false }
        return source === self
            ? reorderTab(drag.id, insertion: insertion)
            : source.moveTab(id: drag.id, to: self, at: insertion)
    }

    /// Moves a tab of this Surface to `insertion`, an index before removal in 0...count.
    func reorderTab(_ id: UUID, insertion: Int) -> Bool {
        guard let from = client.tabs.pages.firstIndex(where: { $0.id == id }) else { return false }
        let to = insertion > from ? insertion - 1 : insertion
        if to != from {
            client.navigate(.move(from: from, to: to))
            announceTabMove(to: to)
        }
        return true
    }

    func announceTabMove(to index: Int) {
        NSAccessibility.post(
            element: self, notification: .announcementRequested,
            userInfo: [
                .announcement: "Moved to tab \(index + 1) of \(client.tabs.pages.count)",
                .priority: NSAccessibilityPriorityLevel.medium.rawValue,
            ])
    }

    private func tabDrop(_ info: any NSDraggingInfo) -> (TabDrag, Int)? {
        let strip = scene.controls.filter { $0.action == .selectTab }
        guard let drag = info.draggingSource as? TabDrag,
            let first = strip.first, let last = strip.last
        else { return nil }
        let point = convert(info.draggingLocation, from: nil)
        guard point.x >= first.bounds.minX - 8, point.x <= last.bounds.maxX + 8,
            abs(point.y - first.bounds.midY) <= first.bounds.height * 0.65 else { return nil }
        let next = strip.first { point.x < $0.bounds.midX }
        return (drag, Int(next?.value ?? last.value + 1))
    }
}
