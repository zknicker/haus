import AppKit

/// AppKit invokes the action methods on the main thread. Look up the current item by ID,
/// so an old accessibility reference can never dispatch to a replacement story.
final class AccessibleControl: NSAccessibilityElement {
    nonisolated let dispatch: @MainActor @Sendable (Request) -> Bool
    enum Request { case press, increase, decrease, brighter, dimmer, menu, focus }

    @MainActor init(view: GalleryView, id: String) {
        let generation = view.scene.generation
        dispatch = { [weak view] request in
            guard let view, view.scene.generation == generation,
                view.activeMenu == nil || view.activeMenu?.owner.id == id,
                let item = view.scene.controls.first(where: { $0.id == id }),
                view.scene.boardAccessibilityAllows(item)
            else { return false }
            view.scene.keyboardNavigation = true
            switch request {
            case .press:
                guard !item.adjustable else { return false }
                view.activate(item)
            case .increase, .decrease:
                guard item.adjustable else { return false }
                if item.isSidebarSplitter { return view.resizeSidebar(item, by: request == .increase ? 16 : -16) }
                if let range = view.scene.settingsSlider(item) {
                    return view.scene.setSettingsSlider(item, range, index: range.index + (request == .increase ? 1 : -1))
                }
                view.scene.adjust(item, by: request == .increase ? 1 : -1)
            case .brighter, .dimmer:
                guard item.action == .saturation else { return false }
                view.scene.adjust(item, by: request == .brighter ? 1 : -1, vertical: true)
            case .menu:
                guard view.contextMenu(for: item) != nil else { return false }
                view.showContextMenu(for: item)
            case .focus:
                if item.action == .boardLane { view.focusBoardLane(item) } else { view.focus(item) }
            }
            return true
        }
        super.init()
    }

    override func accessibilityPerformPress() -> Bool {
        MainActor.assumeIsolated { [dispatch] in dispatch(.press) }
    }
    override func accessibilityPerformIncrement() -> Bool {
        MainActor.assumeIsolated { [dispatch] in dispatch(.increase) }
    }
    override func accessibilityPerformDecrement() -> Bool {
        MainActor.assumeIsolated { [dispatch] in dispatch(.decrease) }
    }
    override func accessibilityPerformShowMenu() -> Bool {
        MainActor.assumeIsolated { [dispatch] in dispatch(.menu) }
    }
    override func setAccessibilityFocused(_ value: Bool) {
        if value { _ = MainActor.assumeIsolated { [dispatch] in dispatch(.focus) } }
    }
    func updateFocus(_ focused: Bool) { super.setAccessibilityFocused(focused) }
}

extension GalleryView {
    func updateAccessibility() {
        guard let window else { return }
        setAccessibilityElement(false)
        let replace = axGeneration != scene.generation
        alignPaneSplitter(replacing: replace)
        var next: [String: AccessibleControl] = [:]
        var children: [Any] = []
        var groupChildren: [Any] = []
        var stripChildren: [Any] = []
        var colorPresetChildren: [NSAccessibilityElement] = []
        let colorPresets = colorPresetAccessibility(in: window)
        let strip = scene.mediaStrip
        let stripAX = strip.map { mediaAccessibility($0, in: window) }
        let namedGroup = scene.tagGroup ?? scene.portraitGroup
        let groupBounds = formGroupBox ?? namedGroup?.bounds
        let group = groupBounds.map { bounds in
            let element = NSAccessibilityElement()
            element.setAccessibilityRole(.group)
            element.setAccessibilityLabel(namedGroup?.label ?? FormStory.group)
            element.setAccessibilityParent(self)
            element.setAccessibilityFrame(window.convertToScreen(convert(bounds, to: nil)))
            return element
        }
        func addChild(_ child: Any, for item: Command) {
            if item.action == .tint, item.type == .target,
                let colorPresets, let option = child as? NSAccessibilityElement
            {
                if colorPresetChildren.isEmpty { children.append(colorPresets) }
                option.setAccessibilityParent(colorPresets)
                option.setAccessibilityValueDescription(GalleryState.hexColor(item.value))
                colorPresetChildren.append(option)
            } else if let stripAX, item.isMediaTile, strip?.bounds.contains(item.bounds) == true {
                if stripChildren.isEmpty { children.append(stripAX) }
                if let element = child as? NSAccessibilityElement { element.setAccessibilityParent(stripAX) }
                stripChildren.append(child)
            } else if let group, groupBounds?.contains(item.bounds) == true {
                if let element = child as? NSAccessibilityElement { element.setAccessibilityParent(group) }
                if let view = child as? NSView { view.setAccessibilityParent(group) }
                groupChildren.append(child)
            } else {
                children.append(child)
            }
        }
        let items = scene.accessibleItems
        let labelled = Set(items.filter { $0.type == .target || $0.type == .disabled }.map(\.title))
        for (index, control) in items.enumerated() {
            let rect = window.convertToScreen(convert(control.bounds, to: nil))
            switch control.type {
            case .text, .value:
                guard !scene.boardDragging,
                    !nativePickers.values.contains(where: { $0.frame.contains(control.bounds) }) else { continue }
                if namedGroup?.bounds.contains(control.bounds) == true { continue }
                if control.type == .value && (control.title == "calendar-day" || control.title == "due-date") { continue }
                let text = scene.accessibilityText(control)
                if text.isEmpty || labelled.contains(text) || (group != nil && text == FormStory.group)
                    || (colorPresets != nil && text == colorPresets?.accessibilityLabel())
                { continue }
                let element = NSAccessibilityElement()
                element.setAccessibilityRole(.staticText)
                element.setAccessibilityParent(self)
                element.setAccessibilityFrame(rect)
                element.setAccessibilityValue(text)
                addChild(element, for: control)
            case .target, .disabled, .readout:
                guard scene.boardAccessibilityAllows(control) else { continue }
                if control.action == .nativePicker || nativeToggles[control.id] != nil {
                    if let cell = nativeCell(control.id) { addChild(cell, for: control) }
                    continue
                }
                if let text = readable[control.id]?.documentView {
                    children.append(text)
                    continue
                }
                if control.action == .search {
                    children.append(finder.editor)
                    continue
                }
                if control.action == .edit && (control.type == .target || formStoryActive) {
                    let editor = editor(for: control)
                    editor.setAccessibilityParent(self)
                    addChild(editor, for: control)
                    if scene.story == .story27_browser,
                        let suggestions = browserAddress.accessibility(in: self, editor: editor) {
                        children.append(suggestions)
                    }
                    continue
                }
                if control.action == .date {
                    children.append(datePicker)
                    continue
                }
                if control.isPaneSplitter {
                    if let paneSplitter { children.append(paneSplitter) }
                    continue
                }
                let key = control.type == .readout ? "readout/\(index)" : control.id
                let child = (replace ? nil : elements[key]) ?? AccessibleControl(view: self, id: key)
                child.setAccessibilityParent(self)
                child.setAccessibilityIdentifier(key)
                child.setAccessibilityFrame(rect)
                child.setAccessibilityLabel(control.reactionLabel)
                child.setAccessibilityEnabled(control.type != .disabled)
                child.updateFocus(scene.focus == key && activeMenu == nil)
                let previous = child.accessibilityValue() as? Int
                let previousChannels = control.action == .saturation ? child.accessibilityValueDescription() : nil
                let selected = control.selected != 0
                child.setAccessibilitySelected(selected)
                switch control.semanticRole {
                case .splitter:
                    child.setAccessibilityRole(.splitter)
                    child.setAccessibilityOrientation(.vertical)
                    if let sidebar = scene.workspaceSidebar {
                        child.setAccessibilityMinValue(208)
                        child.setAccessibilityMaxValue(360)
                        child.setAccessibilityValue(Int(sidebar.value))
                    }
                case .editor: child.setAccessibilityRole(.textArea)
                case .field: child.setAccessibilityRole(.textField)
                case .colorWell:
                    child.setAccessibilityRole(.button)
                    child.setAccessibilityValue(scene.state.colorHex)
                    child.setAccessibilityHelp("Open the color picker.")
                case .status:
                    child.setAccessibilityRole(.staticText)
                    child.setAccessibilityValue(
                        control.action == .boardLane ? "\(control.title), \(control.value)" : control.title)
                case .gridCell where control.isTag:
                    child.setAccessibilityRole(.row)
                    child.setAccessibilityRoleDescription("Tag")
                    child.setAccessibilityHelp(control.type == .target
                        ? "Use Left or Right to move, Delete or Backspace to remove." : nil)
                case .gridCell where control.action == .peek:
                    child.setAccessibilityRole(.button)
                    child.setAccessibilityHelp("Use the arrow keys to explore usage. Escape hides details.")
                case .slider, .progress:
                    if configureStatusReadout(child, control) { break }
                    child.setAccessibilityRole(control.semanticRole == .slider ? .slider : .progressIndicator)
                    if let range = scene.settingsSlider(control) {
                        child.setAccessibilityMinValue(0)
                        child.setAccessibilityMaxValue(Int(range.steps))
                        child.setAccessibilityValue(Int(range.index))
                        child.setAccessibilityValueDescription(range.label)
                        break
                    }
                    child.setAccessibilityMinValue(0)
                    child.setAccessibilityMaxValue(control.action == .hue ? 360 : 100)
                    child.setAccessibilityValue(Int(control.value))
                    if control.action == .saturation {
                        let level = Int((scene.state.color.brightness * 100).rounded())
                        child.setAccessibilityValueDescription("\(control.value)% saturation, \(level)% brightness")
                        child.setAccessibilityHelp(
                            "Left or right changes saturation. Up or down changes brightness.")
                        let dispatch = child.dispatch
                        child.setAccessibilityCustomActions([
                            NSAccessibilityCustomAction(name: "Increase brightness") {
                                MainActor.assumeIsolated { dispatch(.brighter) }
                            },
                            NSAccessibilityCustomAction(name: "Decrease brightness") {
                                MainActor.assumeIsolated { dispatch(.dimmer) }
                            },
                        ])
                    } else {
                        child.setAccessibilityValueDescription(
                            control.action == .hue ? "\(control.value)°" : "\(control.value)%")
                    }
                case .radio, .segment, .tab, .check, .toggle, .checkbox, .gridCell:
                    child.setAccessibilityRole(
                        [ControlRole.radio, .segment, .tab].contains(control.semanticRole) ? .radioButton : .checkBox)
                    child.setAccessibilityValue(Int(control.selected))
                case .popup:
                    child.setAccessibilityRole(.popUpButton)
                    child.setAccessibilityExpanded(activeMenu?.owner.id == key)
                    child.setAccessibilityValue(scene.menus[key]?.first(where: \.menuSelected)?.title)
                case .disclosure:
                    child.setAccessibilityRole(.disclosureTriangle)
                    child.setAccessibilityExpanded(selected)
                    child.setAccessibilityValue(Int(control.selected))
                case .link: child.setAccessibilityRole(.link)
                case .row, .movable:
                    if control.semanticRole == .movable {
                        child.setAccessibilityHelp(
                            "Space to lift, arrows to move, Space to drop, Escape to cancel.")
                    }
                    child.setAccessibilityRole(.button)
                    child.setAccessibilityValueDescription(selected ? "Selected" : nil)
                default: child.setAccessibilityRole(.button)
                }
                configureCalendarAccessibility(child, control)
                configureCollectionAccessibility(child, control)
                if scene.menus[key] != nil && control.action != .menu && control.semanticRole != .movable && !control.isTag {
                    child.setAccessibilityHelp("Control-Return for options.")
                }
                if control.action == .boardHandle {
                    child.setAccessibilityHelp("Pick up this issue. Tab chooses a status, Return drops, and Escape cancels.")
                }
                let valueChanged = previous != nil && previous != child.accessibilityValue() as? Int
                let channelsChanged = previousChannels != nil && previousChannels != child.accessibilityValueDescription()
                if valueChanged || channelsChanged {
                    NSAccessibility.post(element: child, notification: .valueChanged)
                }
                next[key] = child
                addChild(child, for: control)
            default: continue
            }
        }
        if let menu = activeMenu, let trigger = next[menu.owner.id], let accessibility = menu.accessibility {
            elements = next
            axGeneration = scene.generation
            let children: [Any?] = [trigger, menu.filter?.field, accessibility.element, menu.empty, menu.effort?.slider]
            setAccessibilityChildren(children.compactMap { $0 })
            NSAccessibility.post(element: self, notification: .layoutChanged)
            announcedFocus = nil
            return
        }
        stripAX?.setAccessibilityChildren(stripChildren)
        colorPresets?.setAccessibilityChildren(colorPresetChildren)
        if let group {
            group.setAccessibilityChildren(groupChildren)
            children.append(group)
        }
        if let liveConversation { liveConversation.includeActions(in: &children) }
        if let calendar = calendarAccessibility(in: window) {
            for case let element as NSAccessibilityElement in children { element.setAccessibilityParent(calendar) }
            calendar.setAccessibilityChildren(children)
            children = [calendar]
        }
        let changed = announcedFocus == nil || replace || next.keys != elements.keys
        elements = next
        if scene.ownsCommandInput { CommandInput.link(in: self) }
        axGeneration = scene.generation
        setAccessibilityChildren(children)
        if changed { NSAccessibility.post(element: self, notification: .layoutChanged) }
        if replace || announcedFocus != scene.focus, let id = scene.focus, let focused = next[id] {
            NSAccessibility.post(element: focused, notification: .focusedUIElementChanged)
        }
        announcedFocus = scene.focus
    }
}
