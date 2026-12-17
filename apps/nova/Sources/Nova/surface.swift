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
    private var client: Conversation { scene.client }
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
            let button = NSButton(title: "", target: self, action: #selector(activateControl))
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
            button.toolTip = button.title
        }
        renderer.invalidate()
        updateMotion()
        if window != nil { draw() }
    }

    @objc private func activateControl(_ sender: NSButton) {
        let control = scene.controls[sender.tag]
        switch control.action {
        case .channel:
            client.open(client.channels[Int(control.value)])
            window?.makeFirstResponder(editor)
        case .reload: reload()
        case .send: client.send()
        case .transcript, .editor: preconditionFailure("Native input")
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
