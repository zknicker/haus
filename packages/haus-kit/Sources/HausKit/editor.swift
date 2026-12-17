import AppKit

/// TextKit owns composition, selection, undo and the system's text-services menu.
@MainActor public final class KitEditor: NSTextView {
    public var submit: (() -> Void)?
    public var advance: ((Bool) -> Void)?
    public var focused: (() -> Void)?
    public var cancel: (() -> Void)?
    public var navigate: ((Int) -> Void)?
    public var placeholder = "" { didSet { needsDisplay = true } }
    public var multiline = false
    private let history = UndoManager()
    public override var undoManager: UndoManager? { history }

    public func configure() {
        drawsBackground = false
        isRichText = false
        importsGraphics = false
        isAutomaticQuoteSubstitutionEnabled = false
        isAutomaticDashSubstitutionEnabled = false
        allowsUndo = true
        usesFindBar = false
        textContainerInset = .zero
        textContainer?.lineFragmentPadding = 0
        isHorizontallyResizable = false
        isVerticallyResizable = true
        textContainer?.widthTracksTextView = true
        maxSize = CGSize(
            width: CGFloat.greatestFiniteMagnitude, height: CGFloat.greatestFiniteMagnitude)
        autoresizingMask = [.width]
    }

    public override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        focused?()
        return true
    }

    public override func draw(_ rect: NSRect) {
        super.draw(rect)
        if string.isEmpty && !hasMarkedText() {
            (placeholder as NSString).draw(
                in: bounds.insetBy(dx: textContainerInset.width, dy: textContainerInset.height),
                withAttributes: [
                    .font: font ?? NSFont.systemFont(ofSize: 14),
                    .foregroundColor: NSColor.placeholderTextColor,
                ])
        }
    }

    public override func keyDown(with event: NSEvent) {
        if hasMarkedText() {
            super.keyDown(with: event)
            return
        }
        let flags = event.modifierFlags.intersection([.command, .control, .option, .shift])
        switch event.keyCode {
        case 36, 76:
            if flags == .shift && multiline {
                insertNewlineIgnoringFieldEditor(nil)
                return
            }
            if flags.isEmpty, let submit {
                submit()
                return
            }
        case 48:
            if let advance {
                advance(flags.contains(.shift))
                return
            }
        case 53:
            if let cancel {
                cancel()
                return
            }
        case 125, 126:
            if flags.isEmpty, let navigate {
                navigate(event.keyCode == 125 ? 1 : -1)
                return
            }
        default: break
        }
        super.keyDown(with: event)
    }

    public func replaceContent(_ value: String) {
        guard string != value || hasMarkedText() else { return }
        unmarkText()
        string = value
        history.removeAllActions()
    }
}
