import AppKit

extension Proof {
    // Each crop comes from the rendered window, including the native text overlays.
    func review() throws {
        view.window?.setContentSize(CGSize(width: 1300, height: 836))
        view.window?.contentView?.layoutSubtreeIfNeeded()
        var metrics: [String: CGFloat] = [:]
        var menuOptions: [String: MenuReviewOptions] = [:]
        func corner(_ name: String, _ item: Command) {
            metrics[name + "CornerRadius"] = CGFloat(item.radius)
            metrics[name + "CornerExponent"] = item.curve == 1 ? 1 : 1.5
        }
        func measure(_ name: String, _ box: CGRect) {
            metrics[name + "Width"] = box.width
            metrics[name + "Height"] = box.height
        }
        func capturePanel(_ name: String, panel: CGRect, anchor: CGRect, padding: CGFloat) throws {
            measure(name, panel)
            metrics[name + "End"] = panel.maxX - anchor.maxX
            metrics[name + "Above"] = panel.maxY <= anchor.minY ? 1 : 0
            metrics[name + "Gap"] = max(anchor.minY - panel.maxY, panel.minY - anchor.maxY)
            metrics[name + "RoomBelow"] = view.bounds.maxY - anchor.maxY
            metrics[name + "RoomAbove"] = anchor.minY - view.bounds.minY
            try save(name, crop: panel.union(anchor).insetBy(dx: -padding, dy: -padding))
        }
        func popup(_ name: String, padding: CGFloat = 20, anchor: CGRect? = nil) throws -> CGRect {
            guard scene.modal, let card = scene.accessibleItems.first(where: { $0.type == .card }) else {
                throw GalleryError.failed("Missing in-window popover " + name)
            }
            if name == "color" || name == "reactions" { corner(name, card) }
            if let anchor {
                try capturePanel(name, panel: card.bounds, anchor: anchor, padding: padding)
            } else {
                measure(name, card.bounds)
                try save(name, crop: card.bounds.insetBy(dx: -padding, dy: -padding))
            }
            return card.bounds
        }

        try open("Sidebar", "Workspace")
        let search = try find("Search"), create = try find("New")
        corner("sidebarSearch", search)
        corner("sidebarNew", create)
        measure("sidebarNew", create.bounds)
        metrics["sidebarGap"] = create.bounds.minX - search.bounds.maxX
        metrics["sidebarSearchHeight"] = search.bounds.height
        try save("sidebar", crop: search.bounds.union(create.bounds).insetBy(dx: -8, dy: -7))

        try open("Workspace tabs")
        let tab = try find("Blippy")
        let close = try find("Close Blippy")
        let frame = tab.bounds.union(close.bounds)
        guard let card = scene.items.last(where: { $0.type == .card && $0.bounds.contains(frame) }),
            let mark = scene.items.first(where: { $0.type == .photo && card.bounds.contains($0.bounds) }),
            close.bounds.maxX < card.bounds.maxX
        else { throw GalleryError.failed("Tab layout") }
        corner("tabs", card)
        corner("tabClose", close)
        corner("tabMark", mark)
        measure("tabs", card.bounds)
        try hover(tab)
        try save("tabs", crop: card.bounds.insetBy(dx: -38, dy: -21).offsetBy(dx: 0, dy: 17))

        try open("Home composer")
        try choose(find("Device"), "Development Mac")
        try choose(find("Model"), "GPT-5.6 Sol")
        let device = try find("Device")
        let repository = try find("Repository")
        let pickerRow = CGRect(x: device.bounds.minX - 20, y: device.bounds.minY - 20, width: 608, height: 65)
        for (name, picker) in [("home", repository), ("device", device)] {
            try hover(picker)
            guard let icon = scene.items.first(where: { $0.type == .symbol && picker.bounds.contains($0.bounds) })
            else { throw GalleryError.failed("Picker icon") }
            metrics[name + "Inset"] = icon.bounds.minX - picker.bounds.minX
            try save(name, crop: pickerRow)
        }
        guard let devicePicker = view.nativePickers[device.id], let selected = devicePicker.selectedItem?.title else {
            throw GalleryError.failed("Missing native Device picker")
        }
        menuOptions["device-menu"] = MenuReviewOptions(items: devicePicker.itemArray.map(\.title), selected: selected)
        try choose(device, "Cloud")
        scene.hover = nil
        guard devicePicker.cell?.accessibilityValue() as? String == "Cloud",
            view.window?.firstResponder === devicePicker, scene.focusRing == device.id
        else { throw GalleryError.failed("Device selection and keyboard focus") }
        try save("device-selected", crop: pickerRow)
        try choose(find("Device"), "Development Mac")

        let menuName = "home-menu"
        try click(repository)
        guard let menu = view.activeMenu, menu.surface.isSelection,
            let selectedRepository = menu.options.first(where: \.menuSelected)?.title
        else { throw GalleryError.failed("Missing in-window repository picker") }
        let rect = view.convert(menu.surface.panel, from: menu.surface)
        measure(menuName, rect)
        metrics[menuName + "Start"] = rect.minX - repository.bounds.minX
        metrics[menuName + "Gap"] = rect.minY - repository.bounds.maxY
        menuOptions[menuName] = MenuReviewOptions(items: menu.options.map(\.title), selected: selectedRepository)
        try save(menuName, crop: rect.union(repository.bounds).insetBy(dx: -14, dy: -14))
        try key("@escape")
        guard view.activeMenu == nil, scene.focused?.id == repository.id else {
            throw GalleryError.failed("Repository picker focus return")
        }

        let models = try checkPickers { name, panel, trigger in
            try capturePanel(name, panel: panel, anchor: trigger, padding: 14)
        }
        menuOptions["model"] = MenuReviewOptions(items: models, selected: models[0])

        try open("AI chat")
        let message = try find("The unread badges are in.")
        try hover(message)
        let bubble = scene.controlFrame(message).bounds
        corner("message", scene.controlFrame(message))
        measure("message", bubble)
        try clickText(message, crop: bubble.insetBy(dx: -60, dy: -60))
        try choose(message, "Message actions")
        _ = try popup("context")
        let add = try find("Add reaction")
        try click(add)
        _ = try popup("reactions", padding: 13, anchor: add.bounds)
        try key("@escape")
        try key("@escape")
        try key("@context")
        guard scene.modal, scene.focusRing != nil else { throw GalleryError.failed("Keyboard message actions") }
        try key("@escape")
        guard scene.focusRing == message.id else { throw GalleryError.failed("Keyboard focus return") }
        try reviewLiveConversation()

        try reviewStickers()
        try open("Decisions")
        for state in ["decision", "answer"] {
            if state == "answer" { try press("Write a reply") }
            guard
                let bubble = scene.items.first(where: {
                    $0.type == .fill && CGFloat($0.radius) == KitMetrics.bubbleRadius
                })
            else { throw GalleryError.failed("Missing decision") }
            if state == "decision" {
                corner(state, bubble)
                corner("decisionAction", try find("Friday afternoon"))
            }
            measure(state, bubble.bounds)
            try save(state, crop: bubble.bounds.insetBy(dx: -20, dy: -20))
        }
        try press("Cancel")
        try open("Inbox")
        let link = try find("Open chat")
        guard let inbox = scene.items.last(where: { $0.type == .card && $0.bounds.contains(link.bounds) })
        else { throw GalleryError.failed("Inbox card") }
        guard let band = scene.items.first(where: { $0.type == .fill && inbox.bounds.contains($0.bounds) }) else {
            throw GalleryError.failed("Inbox header")
        }
        corner("inbox", inbox)
        corner("inboxBand", band)
        corner("inboxAction", try find("Friday afternoon"))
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
        try reviewSearch(measure: measure)
        try reviewControls(measure: measure)
        try JSONEncoder().encode(scene.pages.map(\.title)).write(
            to: destination.appendingPathComponent("pages.json"))
        try JSONEncoder().encode(metrics).write(to: destination.appendingPathComponent("metrics.json"))
        try JSONEncoder().encode(menuOptions).write(to: destination.appendingPathComponent("menu-options.json"))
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

private struct MenuReviewOptions: Encodable {
    let items: [String]
    let selected: String
}
