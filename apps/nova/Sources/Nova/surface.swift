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
    let promptScroll = NSTextView.scrollableTextView()
    private(set) var buttons: [TargetButton] = []
    private(set) var submissions = 0
    private(set) var time: Float = 1.25
    var client: Conversation { scene.client }
    private var wheel: CGFloat = 0

    init(_ scene: Scene, _ renderer: Renderer) {
        self.scene = scene
        self.renderer = renderer
        super.init(frame: CGRect(origin: .zero, size: scene.size), device: renderer.device)
        isPaused = true
        preferredFramesPerSecond = 30
        delegate = self
        editor.font = .systemFont(ofSize: 15)
        editor.drawsBackground = false
        editor.isBordered = false
        editor.usesSingleLineMode = true
        editor.lineBreakMode = .byClipping
        editor.delegate = self
        addSubview(transcript.scroll)
        addSubview(editor)
        installPrompt()
        installBrowser()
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
            addSubview(button)
        }
        for (button, (index, target)) in zip(buttons, targets) {
            button.tag = index
            button.title = scene.identifier(target)
            button.frame = target.bounds
            button.setAccessibilityLabel(button.title)
            let row = target.action == .sidebar ? scene.rows[Int(target.value)] : nil
            let unread = row?.chat?.unreadCount ?? 0
            button.setAccessibilityValue(unread > 0 ? "\(unread) unread" : nil)
            button.setAccessibilitySelected(
                (row?.destination != nil && row?.destination == client.destination)
                    || (target.action == .selectTab && scene.tabs.active == Int(target.value))
                    || (target.action == .selectPage && scene.browser.active == Int(target.value)))
            button.toolTip = button.title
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
        NSApp.isActive && window?.isKeyWindow == true && window?.occlusionState.contains(.visible) == true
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
        client.send()
        return true
    }

    override func scrollWheel(with event: NSEvent) {
        let point = convert(event.locationInWindow, from: nil)
        guard let sidebar = scene.controls.first(where: { $0.action == .sidebar }),
            point.x < sidebar.bounds.maxX
        else { return }
        wheel -= event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : 36)
        let steps = Int32(wheel / 36)
        if steps != 0 {
            wheel -= CGFloat(steps) * 36
            refresh(scroll: steps)
        }
    }
}
