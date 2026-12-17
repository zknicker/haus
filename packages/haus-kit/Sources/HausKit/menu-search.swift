import AppKit

/// The field editor owns composition, selection and the system clear button.
@MainActor public final class KitMenuSearch: NSView, NSSearchFieldDelegate {
    public let field = NSSearchField()
    public var onChange: ((String) -> Void)?
    public var onCommand: ((Selector) -> Bool)?
    private let title: NSTextField?

    public init(placeholder: String, title: String? = nil) {
        self.title = title.map { NSTextField(labelWithString: $0) }
        super.init(frame: .init(x: 0, y: 0, width: 170, height: title == nil ? 33 : 55))
        field.placeholderString = placeholder
        field.setAccessibilityLabel(placeholder)
        field.sendsSearchStringImmediately = true
        field.bezelStyle = .roundedBezel
        field.wantsLayer = true
        field.layer?.masksToBounds = true
        field.layer?.borderWidth = 0.5
        field.delegate = self
        addSubview(field)
        if let title = self.title { addSubview(title) }
    }

    public required init?(coder: NSCoder) { nil }
    public override var isFlipped: Bool { true }

    public func style(_ palette: Palette) {
        field.font = palette.fonts[7]
        field.layer?.backgroundColor = palette[.default_hover].cgColor
        field.layer?.borderColor = palette[.text].withAlphaComponent(0.38).cgColor
        title?.font = palette.fonts[1]
        title?.textColor = palette[.muted]
    }

    public override func layout() {
        super.layout()
        field.frame = .init(x: 0, y: 0, width: bounds.width, height: 27)
        field.layer?.cornerRadius = field.bounds.height / 2
        title?.frame = .init(x: 6, y: 34, width: bounds.width - 12, height: 19)
    }

    public func controlTextDidChange(_ notification: Notification) {
        if (field.currentEditor() as? NSTextView)?.hasMarkedText() != true { onChange?(field.stringValue) }
    }

    public func control(_ control: NSControl, textView: NSTextView, doCommandBy command: Selector) -> Bool {
        !textView.hasMarkedText() && onCommand?(command) == true
    }
}
