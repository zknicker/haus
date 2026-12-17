import AppKit
import Display
import HausKit
import MetalKit
import NovaClient

@MainActor final class Surface: MTKView, MTKViewDelegate, NSTextFieldDelegate {
    let scene: Scene
    let renderer: Renderer
    let transcript = Transcript()
    let editor = NSTextField()
    private(set) var buttons: [NSButton] = []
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
        let active = client.connection == .starting || client.draft.sending
        isPaused =
            !active || window?.occlusionState.contains(.visible) != true
            || NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    }

    func refresh(scroll: Int32 = 0) {
        scene.rebuild(size: bounds.size, appearance: effectiveAppearance, scroll: scroll)
        let controls = scene.controls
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
            let placeholder = "Message #\(client.selected?.name ?? "")"
            editor.placeholderString = placeholder
            editor.setAccessibilityLabel(placeholder)
            if editor.isEditable == client.draft.sending { editor.isEditable = !client.draft.sending }
            if editor.stringValue != client.draft.text { editor.stringValue = client.draft.text }
        }
        let targets = controls.enumerated().filter { ![.transcript, .editor].contains($0.element.action) }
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
            let unread = target.action == .channel ? client.channels[Int(target.value)].unreadCount : 0
            button.setAccessibilityValue(unread > 0 ? "\(unread) unread" : nil)
            button.setAccessibilitySelected(
                target.action == .selectTab && scene.tabs.active == Int(target.value))
            button.toolTip = button.title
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
        guard let chat = client.selected else { return }
        let reading = isReadingWindow
        let sequence = reading ? transcript.visibleSequence(in: chat.id) : 0
        client.visible(chatID: chat.id, sequence: sequence, focused: reading)
    }

    @objc private func activateControl(_ sender: TargetButton) {
        let control = scene.controls[sender.tag]
        let index = Int(control.value)
        if sender.middle {
            switch control.action {
            case .selectTab, .closeTab: navigate(.close(index))
            case .channel: client.navigate(.open(client.channels[index].id, background: true))
            default: break
            }
            return
        }
        switch control.action {
        case .channel:
            let id = client.channels[index].id
            if sender.modifiers.contains(.shift) {
                navigate(.open(id, background: false))
            } else if sender.modifiers.contains(.command) {
                client.navigate(.open(id, background: true))
            } else {
                navigate(.go(id))
            }
        case .selectTab: navigate(.select(index))
        case .closeTab: navigate(.close(index))
        case .back: navigate(.back)
        case .forward: navigate(.forward)
        case .reload: reload()
        case .send: client.send()
        case .transcript, .editor: preconditionFailure("Native input")
        }
    }

    func navigate(_ action: Navigation) {
        let previous = client.tabs.current?.id
        client.navigate(action)
        if case .close = action, previous == client.tabs.current?.id { return }
        window?.makeFirstResponder(editor)
        if let field = editor.currentEditor() {
            field.selectedRange = NSRange(location: field.string.utf16.count, length: 0)
        }
    }

    @objc func reload() {
        if client.connection == .stopped { Task { await client.start() } } else { client.refresh() }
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
        guard let channel = scene.controls.first(where: { $0.action == .channel }),
            point.x < channel.bounds.maxX
        else { return }
        wheel -= event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : 38)
        let steps = Int32(wheel / 38)
        if steps != 0 {
            wheel -= CGFloat(steps) * 38
            refresh(scroll: steps)
        }
    }
}
