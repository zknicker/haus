import AppKit

extension Proof {
    // Each crop comes from the rendered window, including the native text overlays.
    func review() throws {
        view.window?.setContentSize(CGSize(width: 1300, height: 836))
        view.window?.contentView?.layoutSubtreeIfNeeded()
        var metrics: [String: CGFloat] = [:]
        func measure(_ name: String, _ box: CGRect) {
            metrics[name + "Width"] = box.width
            metrics[name + "Height"] = box.height
        }
        func popup(_ name: String, padding: CGFloat = 20) throws -> CGRect {
            guard scene.modal, let card = scene.accessibleItems.first(where: { $0.type == .card }) else {
                throw GalleryError.failed("Missing in-window popover " + name)
            }
            measure(name, card.bounds)
            try save(name, crop: card.bounds.insetBy(dx: -padding, dy: -padding))
            return card.bounds
        }

        try open("Workspace tabs")
        let tab = try find("Blippy")
        let close = try find("Close Blippy")
        let frame = tab.bounds.union(close.bounds)
        guard let card = scene.items.last(where: { $0.type == .card && $0.bounds.contains(frame) }),
            scene.items.contains(where: { $0.type == .photo && card.bounds.contains($0.bounds) }),
            close.bounds.maxX < card.bounds.maxX
        else { throw GalleryError.failed("Tab layout") }
        measure("tabs", card.bounds)
        try hover(tab)
        try save("tabs", crop: card.bounds.insetBy(dx: -38, dy: -21).offsetBy(dx: 0, dy: 17))

        try open("Home composer")
        try choose(find("Device"), "Development Mac")
        try choose(find("Model"), "GPT-5.6 Sol")
        let device = try find("Device")
        for (name, picker) in [("home", try find("Repository")), ("device", device)] {
            try hover(picker)
            guard let icon = scene.items.first(where: { $0.type == .symbol && picker.bounds.contains($0.bounds) })
            else { throw GalleryError.failed("Picker icon") }
            metrics[name + "Inset"] = icon.bounds.minX - picker.bounds.minX
            try save(
                name, crop: CGRect(x: device.bounds.minX - 20, y: picker.bounds.minY - 20, width: 608, height: 65))
        }

        try open("AI chat")
        let message = try find("The unread badges are in.")
        try hover(message)
        let bubble = scene.controlFrame(message).bounds
        measure("message", bubble)
        try clickText(message, crop: bubble.insetBy(dx: -60, dy: -60))
        try choose(message, "Message actions")
        _ = try popup("context")
        try press("Add reaction")
        _ = try popup("reactions", padding: 13)
        try key("@escape")
        try key("@escape")
        try key("@context")
        guard scene.modal, scene.focusRing != nil else { throw GalleryError.failed("Keyboard message actions") }
        try key("@escape")
        guard scene.focusRing == message.id else { throw GalleryError.failed("Keyboard focus return") }

        try open("Decisions")
        for state in ["decision", "answer"] {
            if state == "answer" { try press("Write a reply") }
            guard
                let bubble = scene.items.first(where: {
                    $0.type == .fill && CGFloat($0.radius) == KitMetrics.bubbleRadius
                })
            else { throw GalleryError.failed("Missing decision") }
            measure(state, bubble.bounds)
            try save(state, crop: bubble.bounds.insetBy(dx: -20, dy: -20))
        }
        try press("Cancel")
        try open("Inbox")
        let link = try find("Open chat")
        guard let inbox = scene.items.last(where: { $0.type == .card && $0.bounds.contains(link.bounds) })
        else { throw GalleryError.failed("Inbox card") }
        measure("inbox", inbox.bounds)
        try save("inbox", crop: inbox.bounds.insetBy(dx: -20, dy: -20))
        try taskMotion(&metrics)

        try open("Color picker")
        let swatch = try find("Choose color")
        try press("Choose color")
        let picker = try popup("color", padding: 42)
        guard abs(picker.maxX - swatch.bounds.maxX) < 1,
            (0...10).contains(picker.minY - swatch.bounds.maxY),
            !NSColorPanel.sharedColorPanelExists || !NSColorPanel.shared.isVisible
        else { throw GalleryError.failed("Detached color picker") }
        try key("@escape")
        try JSONEncoder().encode(scene.pages.map(\.title)).write(
            to: destination.appendingPathComponent("pages.json"))
        try JSONEncoder().encode(metrics).write(to: destination.appendingPathComponent("metrics.json"))
    }

    func hover(_ target: Command) throws {
        let point = view.convert(CGPoint(x: target.bounds.midX, y: target.bounds.midY), to: nil)
        view.mouseMoved(with: try pointer(.mouseMoved, at: point))
    }

    func pointer(_ event: NSEvent.EventType, at point: CGPoint, count: Int = 1) throws -> NSEvent {
        guard
            let value = NSEvent.mouseEvent(
                with: event, location: point, modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: view.window!.windowNumber,
                context: nil,
                eventNumber: 1, clickCount: count, pressure: 1)
        else { throw GalleryError.failed("Pointer event") }
        return value
    }

    private func clickText(_ target: Command, crop: CGRect) throws {
        let point = view.convert(CGPoint(x: target.bounds.midX, y: target.bounds.midY), to: nil)
        let clipboard = view.clipboard.changeCount
        guard let text = view.hitTest(view.superview?.convert(point, from: nil) ?? point) as? Readable else {
            throw GalleryError.failed("Click did not reach message text")
        }
        scene.keyboardNavigation = true
        view.focus(target)
        guard scene.focusRing == target.id, view.window?.firstResponder === text else {
            throw GalleryError.failed("Keyboard focus missing from message")
        }
        for count in [1, 2] {
            let down = try pointer(.leftMouseDown, at: point, count: count)
            NSApp.postEvent(try pointer(.leftMouseUp, at: point, count: count), atStart: true)
            text.mouseDown(with: down)
            guard !text.isEditable, text.isSelectable, scene.focusRing == nil,
                text.focusRingType == .none, clipboard == view.clipboard.changeCount
            else {
                throw GalleryError.failed("Unexpected editing, ring or copy on message click")
            }
            if count == 1 {
                try save("message", crop: crop)
            } else if text.selectedRange().length == 0 {
                throw GalleryError.failed("Double-click did not select a word")
            }
        }
        text.setSelectedRange(NSRange(location: 0, length: 0))
    }
}
