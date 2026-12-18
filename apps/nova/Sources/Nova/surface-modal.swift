import AppKit

extension Surface {
    var activeDialog: SurfaceModal? { subviews.last { $0 is SurfaceModal } as? SurfaceModal }
}

/// One modal responder and accessibility boundary for forms over a Nova window.
class SurfaceModal: NSView {
    private weak var opener: NSView?
    private var serverID: String?
    private var viewerID: String?
    private var openerID: NSUserInterfaceItemIdentifier?
    private(set) weak var host: Surface?
    var keyLoop: [NSView] { [] }
    override var isFlipped: Bool { true }

    init(title: String) {
        super.init(frame: .zero)
        autoresizingMask = [.width, .height]
        setAccessibilityElement(true)
        setAccessibilityRole(.group)
        setAccessibilitySubrole(.dialog)
        setAccessibilityLabel(title)
        setAccessibilityModal(true)
    }

    required init?(coder: NSCoder) { nil }

    func present(in surface: Surface, focus: NSView, returning origin: NSView? = nil) {
        guard surface.activeDialog == nil else { return }
        host = surface
        serverID = surface.client.server?.id
        viewerID = surface.client.viewerID
        opener = origin ?? surface.window?.firstResponder as? NSView
        openerID = opener?.identifier
        frame = surface.bounds
        surface.addSubview(self)
        layoutSubtreeIfNeeded()
        let loop = keyLoop
        for (index, view) in loop.enumerated() {
            view.nextKeyView = loop[(index + 1) % loop.count]
        }
        surface.window?.makeFirstResponder(focus)
        NSAccessibility.post(element: self, notification: .created)
    }

    func validateSession() {
        if host?.client.server?.id != serverID || host?.client.viewerID != viewerID {
            removeFromSuperview()
        }
    }

    func dismiss() {
        guard let host, let window else { return }
        removeFromSuperview()
        let replacement = openerID.flatMap { id in host.buttons.first { $0.identifier == id } }
        for case let view? in [opener, replacement] where view.window === window && !view.isHiddenOrHasHiddenAncestor {
            if window.makeFirstResponder(view) { return }
        }
        host.focusComposer()
    }

    override func mouseDown(with event: NSEvent) {}
    override func rightMouseDown(with event: NSEvent) {}
    override func scrollWheel(with event: NSEvent) {}
    override func cancelOperation(_ sender: Any?) { dismiss() }

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 53 { cancelOperation(self) } else { super.keyDown(with: event) }
    }
}
