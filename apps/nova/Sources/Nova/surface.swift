import AppKit
import Display
import HausKit
import MetalKit
import NovaClient

@MainActor final class Surface: MTKView, MTKViewDelegate, NSTextFieldDelegate {
    let scene: Scene
    let renderer: Renderer
    let transcript = Transcript()
    let divider = Divider()
    let editor = NSTextField()
    let commands = CommandMenu()
    let promptScroll = NSScrollView()
    let prompt = KitEditor(frame: .zero)
    private(set) var buttons: [TargetButton] = []
    private(set) var submissions = 0
    private(set) var time: Float = 1.25
    var client: Conversation { scene.client }
    private var wheel: CGFloat = 0

    init(_ scene: Scene, _ renderer: Renderer) {
        self.scene = scene
        self.renderer = renderer
        super.init(frame: CGRect(origin: .zero, size: scene.size), device: renderer.device)
        colorspace = Renderer.colorSpace
        isPaused = true
        preferredFramesPerSecond = 30
        delegate = self
        editor.font = .systemFont(ofSize: KitMetrics.bodySize)
        editor.drawsBackground = false
        editor.isBordered = false
        editor.usesSingleLineMode = true
        editor.lineBreakMode = .byClipping
        editor.delegate = self
        addSubview(transcript.scroll)
        addSubview(editor)
        installPrompt()
        installBrowser()
        addSubview(commands)
        transcript.scroll.contentView.postsBoundsChangedNotifications = true
        NotificationCenter.default.addObserver(
            self, selector: #selector(viewportChanged), name: NSView.boundsDidChangeNotification,
            object: transcript.scroll.contentView)
        client.changed = { [weak self] in self?.refresh() }
        refresh()
    }

    required init(coder: NSCoder) { fatalError("No storyboard") }
    override var isFlipped: Bool { true }

    override func viewDidChangeEffectiveAppearance() {
        super.viewDidChangeEffectiveAppearance()
        if delegate != nil { refresh() }
    }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {
        if bounds.width >= 700 && bounds.height >= 480 { refresh() }
    }

    func draw(in view: MTKView) {
        guard currentRenderPassDescriptor != nil, let drawable = currentDrawable else { return }
        if !isPaused { time = Float(CACurrentMediaTime().truncatingRemainder(dividingBy: 3600)) }
        _ = renderer.draw(scene, time: time, target: drawable.texture, drawable: drawable)
        submissions += 1
    }

    func updateMotion() {
        let active = client.connection == .starting || client.draft.sending || client.home.submitting
        isPaused =
            !active || window?.occlusionState.contains(.visible) != true
            || NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    }

    func refresh(scroll: Int32 = 0) {
        if client.tabs.current == nil && !commands.isHidden { commands.close() }
        let focusedChat = focusedSidebarChat
        scene.rebuild(size: bounds.size, appearance: effectiveAppearance, scroll: scroll)
        let controls = scene.controls
        alignBrowser()
        alignPrompt()
        let messageArea = controls.first { $0.action == .transcript }
        transcript.scroll.isHidden = messageArea == nil
        if let messageArea {
            transcript.scroll.frame = messageArea.bounds
            transcript.show(client.messages ?? [], viewer: client.viewerID)
        }
        let composer = controls.first { $0.action == .editor }
        editor.isHidden = composer == nil
        if let composer {
            editor.frame = composer.bounds
            let placeholder = "Message \(client.selected?.sidebarTitle ?? client.selectedTask?.title ?? "")"
            editor.placeholderString = placeholder
            editor.setAccessibilityLabel(placeholder)
            if editor.isEditable == client.draft.sending { editor.isEditable = !client.draft.sending }
            if editor.stringValue != client.draft.text { editor.stringValue = client.draft.text }
        }
        let targets = controls.enumerated().filter {
            ![.prompt, .transcript, .editor, .webContent, .divider].contains($0.element.action)
        }
        while buttons.count > targets.count { buttons.removeLast().removeFromSuperview() }
        while buttons.count < targets.count {
            let button = TargetButton(title: "", target: self, action: #selector(activateControl))
            button.isBordered = false
            button.isTransparent = true
            buttons.append(button)
            addSubview(button, positioned: .below, relativeTo: commands)
        }
        for (button, (index, target)) in zip(buttons, targets) {
            button.tag = index
            button.title = scene.label(target)
            button.identifier = NSUserInterfaceItemIdentifier(scene.identifier(target))
            button.frame = target.bounds
            button.setAccessibilityLabel(button.title)
            let row = target.action == .sidebar ? scene.rows[Int(target.value)] : nil
            let unread = row?.chat?.unreadCount ?? 0
            button.setAccessibilityValue(unread > 0 ? "\(unread) unread" : nil)
            button.setAccessibilitySelected(
                (row?.destination != nil && row?.destination == client.destination)
                    || (target.action == .section && client.sections.current?.railItem.rawValue == target.value)
                    || (target.action == .selectTab && scene.tabs.active == Int(target.value))
                    || (target.action == .selectPage && scene.browser.active == Int(target.value)))
            button.toolTip = button.title
        }
        scene.focus = (window?.firstResponder as? TargetButton)?.identifier?.rawValue
        if let hover = scene.hover, !buttons.contains(where: { $0.identifier?.rawValue == hover }) {
            scene.hover = nil
        }
        if let focusedChat, focusedChat != focusedSidebarChat,
            let button = buttons.first(where: { sidebarRow($0)?.chat?.id == focusedChat })
        {
            window?.makeFirstResponder(button)
        }
        renderer.invalidate()
        updateMotion()
        if window != nil { draw() }
        viewportChanged()
    }

    var isReadingWindow: Bool {
        commands.isHidden && NSApp.isActive && window?.isKeyWindow == true
            && window?.occlusionState.contains(.visible) == true
    }

    @objc func viewportChanged() {
        guard let chatID = client.chatID else { return }
        let reading = isReadingWindow
        let sequence = reading ? transcript.visibleSequence(in: chatID) : 0
        client.visible(chatID: chatID, sequence: sequence, focused: reading)
    }

    func controlTextDidChange(_ notification: Notification) {
        client.edit(editor.stringValue)
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy command: Selector) -> Bool {
        guard command == #selector(NSResponder.insertNewline(_:)) else { return false }
        if commands.isHidden { client.send() }
        return true
    }

    override var acceptsFirstResponder: Bool { client.sections.current != nil }

    override func mouseDown(with event: NSEvent) {
        guard commands.isHidden, let item = scene.hit(convert(event.locationInWindow, from: nil)),
            item.action == .editor || item.action == .prompt
        else { return super.mouseDown(with: event) }
        focusComposer()
    }

    override func keyDown(with event: NSEvent) {
        guard client.sections.current != nil else { return super.keyDown(with: event) }
        let rows = Int32(scene.items.filter { $0.type == .value && $0.title == "entry" }.count)
        switch event.keyCode {
        case 125: scene.sectionScroll += 1
        case 126: scene.sectionScroll -= 1
        case 121: scene.sectionScroll += rows
        case 116: scene.sectionScroll -= rows
        default: return super.keyDown(with: event)
        }
        refresh()
    }

    override func scrollWheel(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        let sidebar = scene.controls.first { $0.action == .sidebar }
        let overSidebar = sidebar.map { point.x >= $0.bounds.minX && point.x < $0.bounds.maxX } ?? false
        guard overSidebar || client.sections.current != nil else { return }
        let row: CGFloat = overSidebar ? 36 : 60
        wheel -= event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : row)
        let steps = Int32(wheel / row)
        if steps != 0 {
            wheel -= CGFloat(steps) * row
            if !overSidebar { scene.sectionScroll += steps }
            refresh(scroll: overSidebar ? steps : 0)
        }
    }
}
