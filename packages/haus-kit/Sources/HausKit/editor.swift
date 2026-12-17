import AppKit

/// TextKit owns composition, selection, undo and the system's text-services menu.
@MainActor public final class KitEditor: NSTextView {
    public var submit: (() -> Void)?
    public var advance: ((Bool) -> Void)?
    public var focused: (() -> Void)?
    public var cancel: (() -> Void)?
    public var navigate: ((Int) -> Void)?
    public var handleKey: ((NSEvent) -> Bool)?
    public var placeholder = "" { didSet { needsDisplay = true } }
    public var multiline = false
    public var receiveFiles: ((NSPasteboard) -> Bool)?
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
        maxSize = NSSize(width: 100_000, height: 1_000_000)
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
        if handleKey?(event) == true { return }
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

    public override func readSelection(from pboard: NSPasteboard, type: NSPasteboard.PasteboardType) -> Bool {
        if type == .fileURL || type == .png || type == .tiff, receiveFiles?(pboard) == true { return true }
        return super.readSelection(from: pboard, type: type)
    }

    public override func paste(_ sender: Any?) {
        if receiveFiles?(.general) != true { super.paste(sender) }
    }

    public override func draggingEntered(_ sender: any NSDraggingInfo) -> NSDragOperation {
        if receiveFiles != nil, sender.draggingPasteboard.types?.contains(.fileURL) == true {
            return .copy
        }
        return super.draggingEntered(sender)
    }

    public override func performDragOperation(_ sender: any NSDraggingInfo) -> Bool {
        receiveFiles?(sender.draggingPasteboard) == true || super.performDragOperation(sender)
    }

    public func replaceContent(_ value: String, resetHistory: Bool = false) {
        if resetHistory { history.removeAllActions() }
        guard string != value || hasMarkedText() else { return }
        unmarkText()
        string = value
        history.removeAllActions()
    }
}
