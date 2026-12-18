import AppKit
import Display
import HausKit
import MetalKit
import NovaClient

@MainActor final class Surface: MTKView, MTKViewDelegate {
    var openingDecision: String?
    let scene: Scene
    let renderer: Renderer
    let transcript = Transcript()
    let divider = KitPaneSplitter()
    let editor = KitEditor(frame: .zero)
    let editorScroll = NSScrollView()
    let files = FileStrip()
    let mentions = ComposerMentions()
    let actions = MessageActions(frame: .zero)
    let viewer = ImageViewer(frame: .zero)
    var editingChat: String?
    var manualComposerMotion = false
    var observeDrawable: ((CAMetalDrawable) -> Void)?
    private var resizeSubmission: Int?
    private var redrawPending = false
    let commands = CommandMenu()
    let chatSearch = ChatSearchPanel()
    let projectPicker = KitPicker(label: "Project")
    let machinePicker = KitPicker(label: "Machine")
    let captainFilter = KitPicker(label: "Filter by Captain")
    let promptScroll = NSScrollView()
    let prompt = KitEditor(frame: .zero)
    var modelList: KitSearchList?
    private(set) var buttons: [TargetButton] = []
    private(set) var submissions = 0
    private(set) var time: Float = 1.25
    var client: Conversation { scene.client }
    private var wheel: CGFloat = 0
    private var lastFrame = CACurrentMediaTime()

    init(_ scene: Scene, _ renderer: Renderer) {
        self.scene = scene
        self.renderer = renderer
        super.init(frame: CGRect(origin: .zero, size: scene.size), device: renderer.device)
        colorspace = Renderer.colorSpace
        autoResizeDrawable = false
        isPaused = true
        preferredFramesPerSecond = NSScreen.main?.maximumFramesPerSecond ?? 60
        delegate = self
        addSubview(transcript.scroll)
        installComposer()
        installHomePickers()
        installPrompt()
        registerTabDrops()
        installBrowser()
        addSubview(commands)
        addSubview(chatSearch)
        addSubview(actions)
        addSubview(viewer)
        transcript.scroll.contentView.postsBoundsChangedNotifications = true
        NotificationCenter.default.addObserver(
            self, selector: #selector(viewportChanged), name: NSView.boundsDidChangeNotification,
            object: transcript.scroll.contentView)
        NSWorkspace.shared.notificationCenter.addObserver(
            self, selector: #selector(updateMotion),
            name: NSWorkspace.accessibilityDisplayOptionsDidChangeNotification, object: nil)
        client.changed = { [weak self] in self?.refresh() }
        refresh()
    }

    required init(coder: NSCoder) { fatalError("No storyboard") }
    override var isFlipped: Bool { true }

    override func viewDidChangeEffectiveAppearance() {
        super.viewDidChangeEffectiveAppearance()
        if delegate != nil { refresh() }
    }

    override func setFrameSize(_ newSize: NSSize) {
        super.setFrameSize(newSize)
        // MetalKit still serves the previous drawable inside drawableSizeWillChange.
        if delegate != nil && bounds.size != scene.size && bounds.width >= 700 && bounds.height >= 480 {
            refresh()
        }
    }

    override func viewDidChangeBackingProperties() {
        super.viewDidChangeBackingProperties()
        if delegate != nil { displayChanged() }
    }

    func displayChanged() {
        resizeSubmission = nil
        redrawPending = false
        updateMotion()
        draw()
    }

    func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}
    override func draw() {
        guard window?.occlusionState.contains(.visible) == true else { return }
        if resizeSubmission != nil {
            redrawPending = true
            return
        }
        // Set the size before MTKView acquires a drawable. A second size change
        // would discard it, so coalesce further requests until presentation.
        let pixels = convertToBacking(bounds).size
        if drawableSize != pixels {
            drawableSize = pixels
            resizeSubmission = submissions
        }
        super.draw()
        if resizeSubmission == submissions { resizeSubmission = nil } // No drawable acquired.
    }

    private func finishResize(_ submission: Int) {
        guard submission == resizeSubmission else { return }
        resizeSubmission = nil
        if redrawPending {
            redrawPending = false
            draw()
        }
    }

    func draw(in view: MTKView) {
        guard window?.occlusionState.contains(.visible) == true,
            currentRenderPassDescriptor != nil, let drawable = currentDrawable else { return }
        var onFailure: (@Sendable () -> Void)?
        if let id = resizeSubmission {
            let finish: @Sendable () -> Void = { [weak self] in
                Task { @MainActor in self?.finishResize(id) }
            }
            drawable.addPresentedHandler { _ in finish() }
            onFailure = finish
        }
        let now = CACurrentMediaTime()
        if !isPaused {
            time = Float(now.truncatingRemainder(dividingBy: 3600))
            let delta = Float(now - lastFrame)
            transcript.advanceStickers(by: CGFloat(delta))
            renderer.advanceControls(by: delta)
            if !manualComposerMotion { advanceComposer(by: delta) }
        }
        lastFrame = now
        observeDrawable?(drawable)
        _ = renderer.draw(scene, time: time, target: drawable.texture, drawable: drawable,
                          animateControls: motionAllowed, onFailure: onFailure)
        submissions += 1
        updateMotion()
    }
    var motionAllowed: Bool {
        window?.occlusionState.contains(.visible) == true
            && !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
    }

    @objc func updateMotion() {
        if !motionAllowed && !transcript.manualStamps { transcript.advanceStickers(by: nil) }
        let active = !transcript.movingStickers.isEmpty || client.connection == .starting || client.draft.sending || client.home.submitting
        if !motionAllowed && !manualComposerMotion { advanceComposer(by: ComposerMotion.duration) }
        if !motionAllowed && renderer.controlAnimating { renderer.finishControlMotion() }
        let pause = !motionAllowed || !(active || renderer.controlAnimating || renderer.composer.active)
        if pause != isPaused {
            lastFrame = CACurrentMediaTime()
            isPaused = pause
        }
    }

    func refresh(scroll: Int32 = 0) {
        if client.tabs.current == nil && !commands.isHidden { commands.close() }
        activeDialog?.validateSession()
        (activeDialog as? TaskDetailsDialog)?.syncOpenButton()
        chatSearch.sync()
        let recoveryFocus = (window?.firstResponder as? TargetButton).flatMap { $0.isRecovery ? $0 : nil }
        let sameChat = editingChat == client.chatID && bounds.size == scene.size
        let previousRecovery = scene.recoveryTitle
        scene.rebuild(size: bounds.size, appearance: effectiveAppearance, scroll: scroll)
        if let title = scene.recoveryTitle, previousRecovery != title, sameChat, window?.isKeyWindow == true {
            NSAccessibility.post(element: editor, notification: .announcementRequested,
                userInfo: [.announcement: title, .priority: NSAccessibilityPriorityLevel.medium.rawValue])
        }
        if measureComposer() { scene.rebuild(size: bounds.size, appearance: effectiveAppearance) }
        scene.projectComposer(renderer.composer, animate: sameChat && (motionAllowed || manualComposerMotion))
        let controls = scene.controls
        loadTabPortraits()
        alignBrowser()
        alignHomePickers()
        alignActivityFilter()
        alignPrompt()
        if !viewer.isHidden && viewer.chat != client.chatID { viewer.close() }
        if let id = actions.messageID, client.messages?.contains(where: { $0.id == id }) != true {
            actions.close()
        }
        transcript.show(in: self, frame: messageFrame)
        alignComposer()
        let targets = controls.enumerated().filter {
            !$0.element.isNativeHomePicker
                && ![.prompt, .transcript, .editor, .files, .webContent, .divider, .filter].contains($0.element.action)
        }
        // Reuse each native control by its stable identity so focus and tracking follow a reorder.
        var reusable = buttons.indexedForReuse()
        buttons = targets.map { _, target in
            let id = scene.identifier(target)
            if let button = reusable.removeValue(forKey: id) { return button }
            let button = TargetButton(title: "", target: self, action: #selector(activateControl))
            button.isBordered = false
            button.isTransparent = true
            button.identifier = NSUserInterfaceItemIdentifier(id)
            button.setAccessibilityIdentifier(id)
            addSubview(button, positioned: .below, relativeTo: commands)
            return button
        }
        for button in reusable.values { button.removeFromSuperview() }
        for (button, (index, target)) in zip(buttons, targets) {
            button.tag = index
            button.isEnabled = target.type == .target
            button.title = scene.label(target)
            button.frame = target.bounds
            button.setAccessibilityLabel(button.title)
            button.cell?.setAccessibilityLabel(button.title)
            let isDraft = target.action == .restore || target.action == .discard
            button.setAccessibilityHelp(isDraft ? scene.recoveryPreview(target) : nil)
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
        if let recoveryFocus, recoveryFocus.superview == nil, !editor.isHiddenOrHasHiddenAncestor {
            window?.makeFirstResponder(editor)
        }
        let pickers = availableHomePickers + (captainFilter.isEnabled && !captainFilter.isHidden ? [captainFilter] : [])
        scene.focus = pickers.first { window?.firstResponder === $0 }?.identifier?.rawValue
            ?? (window?.firstResponder as? TargetButton)?.identifier?.rawValue
        if window?.firstResponder === divider { scene.focus = divider.identifier?.rawValue }
        if let hover = scene.hover, !pickers.contains(where: { $0.identifier?.rawValue == hover }),
            !buttons.contains(where: { $0.identifier?.rawValue == hover }) {
            scene.hover = nil
        }
        renderer.invalidate()
        updateMotion()
        if window != nil { draw() }
        viewportChanged()
    }

    override func accessibilityChildren() -> [Any]? {
        if let activeDialog { return [activeDialog] }
        if let list = modelList {
            let open: [Any?] = [list.search?.field, list.accessibility?.element, list.empty, list.effort?.slider]
            return open.compactMap { $0 }
        }
        if actions.modal { return [actions] }
        if !viewer.isHidden { return [viewer] }
        if !commands.isHidden { return [commands] }
        if !chatSearch.isHidden { return [chatSearch] }
        return super.accessibilityChildren()
    }

    override var acceptsFirstResponder: Bool { client.sections.current != nil }

    override func mouseDown(with event: NSEvent) {
        if let list = modelList { return list.pointer(event) }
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
        if let list = modelList { return list.pointer(event) }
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
            syncHoverToPointer()
        }
    }
}
