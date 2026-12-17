import AppKit
import HausModels

extension Surface {
    func save(_ file: AttachmentMetadata, in message: ChatMessage) {
        guard let window else { return }
        let panel = NSSavePanel()
        panel.nameFieldStringValue = file.filename
        panel.beginSheetModal(for: window) { [weak self] result in
            guard let self, result == .OK, let target = panel.url else { return }
            Task {
                do {
                    let source = try await client.file(file, in: message)
                    try Data(contentsOf: source, options: .mappedIfSafe).write(to: target, options: .atomic)
                } catch {
                    await NSAlert(error: error).beginSheetModal(for: window)
                }
            }
        }
    }
}

final class ImageViewer: NSView {
    var picture: NSImageView { stage.picture }
    let caption = NSTextField(labelWithString: "")
    let closeButton = ViewerButton("Close image viewer", icon: "xmark")
    let next = ViewerButton("Next image", icon: "chevron.right")
    let previous = ViewerButton("Previous image", icon: "chevron.left")
    let zoomIn = ViewerButton("Zoom in", icon: "plus", round: false)
    let zoomOut = ViewerButton("Zoom out", icon: "minus", round: false)
    let zoomLabel = NSTextField(labelWithString: "100%")
    private let saveButton = ViewerButton("Download image", icon: "arrow.down.to.line")
    private let stage = ImageViewerStage(frame: .zero)
    private let zoomBar = NSView()
    private let zoomStops: [CGFloat] = [0.1, 0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4]
    private var controls: [ViewerButton] { [closeButton, saveButton, previous, next, zoomOut, zoomIn] }
    private weak var surface: Surface?
    private var trigger: NSUserInterfaceItemIdentifier?
    private var images: [AttachmentMetadata] = []
    private var index = 0
    private var task: Task<Void, Never>?
    private var message: ChatMessage?
    var chat: String? { message?.chatID }
    override var isFlipped: Bool { true }

    override init(frame: CGRect) {
        super.init(frame: frame)
        isHidden = true
        autoresizingMask = [.height, .width]
        setAccessibilityRole(.group)
        setAccessibilityLabel("Image preview")
        caption.lineBreakMode = .byTruncatingTail
        caption.font = .systemFont(ofSize: 14)
        caption.textColor = .white.withAlphaComponent(0.75)
        stage.changed = { [weak self] in self?.updateZoom() }
        stage.dismiss = { [weak self] in self?.close() }
        addSubview(stage)
        addSubview(caption)
        zoomBar.wantsLayer = true
        zoomBar.setAccessibilityElement(false)
        zoomBar.layer?.cornerRadius = 20
        zoomBar.layer?.backgroundColor = NSColor.white.cgColor
        addSubview(zoomBar)
        zoomLabel.alignment = .center
        zoomLabel.font = .monospacedDigitSystemFont(ofSize: 14, weight: .medium)
        zoomLabel.textColor = .black
        addSubview(zoomLabel)
        for control in controls {
            control.target = self
            control.action = #selector(choose)
            addSubview(control)
        }
    }

    required init?(coder: NSCoder) { nil }

    func open(_ message: ChatMessage, selected: AttachmentMetadata, from button: NSButton, in surface: Surface) {
        let files = message.attachments.filter(\.image)
        guard let start = files.firstIndex(of: selected) else { return }
        surface.actions.close()
        self.surface = surface
        self.message = message
        trigger = button.identifier
        frame = surface.bounds
        images = files
        isHidden = false
        show(start)
        window?.makeFirstResponder(closeButton)
        surface.viewportChanged()
    }

    func close() {
        task?.cancel()
        task = nil
        stage.clear()
        message = nil
        images = []
        isHidden = true
        if let trigger, let button = surface?.transcript.control(trigger) { window?.makeFirstResponder(button) }
        else { surface?.focusComposer() }
        surface?.viewportChanged()
    }

    override func draw(_ dirtyRect: NSRect) {
        NSColor.black.withAlphaComponent(0.76).setFill()
        bounds.fill()
    }

    override func layout() {
        super.layout()
        stage.frame = .init(x: 75, y: 68, width: max(0, bounds.width - 150), height: max(0, bounds.height - 158))
        stage.fitImage()
        caption.frame = .init(x: 90, y: 22, width: max(0, bounds.width - 210), height: 20)
        closeButton.frame.origin = .init(x: bounds.width - 58, y: 10)
        saveButton.frame.origin = .init(x: bounds.width - 110, y: 10)
        previous.frame.origin = .init(x: 15, y: bounds.midY + 8)
        next.frame.origin = .init(x: bounds.width - 58, y: bounds.midY + 8)
        zoomBar.frame = .init(x: bounds.midX - 70, y: bounds.height - 62, width: 140, height: 40)
        zoomOut.frame.origin = zoomBar.frame.origin
        zoomIn.frame.origin = .init(x: zoomBar.frame.maxX - 40, y: zoomBar.frame.minY)
        zoomLabel.frame = .init(x: bounds.midX - 30, y: zoomBar.frame.minY + 11, width: 60, height: 19)
    }

    override func mouseDown(with event: NSEvent) {
        if !picture.bounds.contains(picture.convert(event.locationInWindow, from: nil)) { close() }
    }

    @objc private func choose(_ sender: ViewerButton) {
        guard sender.available else { return }
        if sender === saveButton {
            if let message, images.indices.contains(index) { surface?.save(images[index], in: message) }
            return
        }
        if sender === closeButton { close(); return }
        window?.makeFirstResponder(sender)
        if sender === zoomIn {
            if let scale = nextZoom { stage.zoom(to: scale) }
            return
        }
        if sender === zoomOut {
            let scale = zoomStops.last { $0 < stage.magnification - 0.000001 } ?? stage.minMagnification
            stage.zoom(to: max(stage.minMagnification, scale))
            return
        }
        show(index + (sender === next ? 1 : -1))
    }

    func key(_ event: NSEvent, from sender: ViewerButton) -> Bool {
        switch event.keyCode {
        case 53: close()
        case 123: show(index - 1)
        case 124: show(index + 1)
        case 36, 49: choose(sender)
        case 48:
            let active = controls.filter { $0.available }
            let step = event.modifierFlags.contains(.shift) ? -1 : 1
            let i = active.firstIndex(of: sender) ?? (step > 0 ? -1 : 0)
            window?.makeFirstResponder(active[(i + step + active.count) % active.count])
        default: return false
        }
        return true
    }

    private func show(_ i: Int) {
        guard let surface, let message, images.indices.contains(i) else { return }
        index = i
        let file = images[i]
        caption.stringValue = file.filename
        previous.available = i > 0
        next.available = i+1 < images.count
        previous.isHidden = images.count == 1
        next.isHidden = images.count == 1
        picture.setAccessibilityLabel(file.filename)
        picture.setAccessibilityHelp("\(i + 1) of \(images.count)")
        saveButton.setAccessibilityLabel("Download \(file.filename)")
        stage.clear()
        task?.cancel()
        task = Task {
            do {
                let url = try await surface.client.file(file, in: message)
                let (image, size) = try await viewerImage(url)
                try Task.checkCancellation()
                stage.show(image, at: size)
                NSAccessibility.post(element: caption, notification: .valueChanged)
            } catch {
                if !Task.isCancelled { caption.stringValue = "Couldn’t display \(file.filename)" }
            }
        }
    }

    private var nextZoom: CGFloat? { zoomStops.first { $0 > stage.magnification + 0.000001 } }

    private func updateZoom() {
        let percentage = "\(Int((100 * stage.magnification).rounded()))%"
        if zoomLabel.stringValue != percentage { zoomLabel.stringValue = percentage }
        zoomIn.available = picture.image != nil && nextZoom != nil
        zoomOut.available = picture.image != nil && stage.magnification > stage.minMagnification + 0.000001
    }
}

final class ViewerButton: NSButton {
    var available = true {
        didSet {
            guard available != oldValue else { return }
            setAccessibilityEnabled(available)
            alphaValue = available ? 1 : 0.4
        }
    }

    init(_ name: String, icon: String, round: Bool = true) {
        let size: CGFloat = round ? 42 : 40
        super.init(frame: .init(x: 0, y: 0, width: size, height: size))
        isBordered = false
        imagePosition = .imageOnly
        image = NSImage(systemSymbolName: icon, accessibilityDescription: name)?
            .withSymbolConfiguration(.init(pointSize: round ? 21 : 17, weight: .medium))
        contentTintColor = .black
        if round {
            wantsLayer = true
            layer?.cornerRadius = size / 2
            layer?.backgroundColor = NSColor.white.cgColor
        }
        toolTip = name
        setAccessibilityLabel(name)
    }

    required init?(coder: NSCoder) { nil }
    override var acceptsFirstResponder: Bool { true }

    override func keyDown(with event: NSEvent) {
        if (superview as? ImageViewer)?.key(event, from: self) != true { super.keyDown(with: event) }
    }
}
