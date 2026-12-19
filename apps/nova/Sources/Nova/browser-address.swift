import AppKit
import HausKit

@MainActor final class AddressBar: NSView {
    let input = BrowserAddress()

    init() {
        super.init(frame: .zero)
        addSubview(input)
    }

    required init?(coder: NSCoder) { nil }

    override func layout() {
        super.layout()
        let height = input.intrinsicContentSize.height
        input.frame = NSRect(x: 10, y: round(bounds.midY - height / 2), width: max(0, bounds.width - 20), height: height)
    }

    override func mouseDown(with event: NSEvent) { input.focus() }

    override func draw(_ dirtyRect: NSRect) {
        let radius = bounds.height / 2
        NSColor.labelColor.withAlphaComponent(input.currentEditor() == nil ? 0.16 : 0.72).setStroke()
        NSBezierPath(roundedRect: bounds.insetBy(dx: 0.5, dy: 0.5), xRadius: radius, yRadius: radius).stroke()
        super.draw(dirtyRect)
    }
}

@MainActor final class BrowserAddress: NSTextField, NSTextFieldDelegate {
    private var pageID: UUID?
    private var url: URL?
    var visit: ((URL) -> Void)?

    init() {
        super.init(frame: .zero)
        isEditable = true
        placeholderString = "Search or enter a URL"
        setAccessibilityLabel("Address")
        isBezeled = false
        isBordered = false
        drawsBackground = false
        focusRingType = .none
        font = .systemFont(ofSize: 13)
        usesSingleLineMode = true
        delegate = self
    }

    required init?(coder: NSCoder) { nil }

    func update(_ location: URL?, id: UUID) {
        if id != pageID { abortEditing() }
        pageID = id
        url = location
        if currentEditor() == nil { showLocation() }
    }

    func focus() {
        if currentEditor() == nil { window?.makeFirstResponder(self) }
        editAddress()
    }

    override func becomeFirstResponder() -> Bool {
        cell?.isScrollable = true
        guard super.becomeFirstResponder() else {
            showLocation()
            return false
        }
        superview?.needsDisplay = true
        editAddress()
        return true
    }

    private func editAddress() {
        guard let editor = currentEditor() as? NSTextView else { return }
        if let url { editor.string = url.absoluteString }
        editor.selectAll(nil)
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        switch selector {
        case #selector(NSResponder.insertNewline(_:)):
            if let address = Self.resolve(textView.string) { visit?(address) } else { NSSound.beep() }
            return true
        case #selector(NSResponder.cancelOperation(_:)):
            textView.string = url?.absoluteString ?? ""
            textView.selectAll(nil)
            return true
        default: return false
        }
    }

    func controlTextDidEndEditing(_ notification: Notification) {
        showLocation()
    }

    private func showLocation() {
        // A tab switch can abort the field editor without a didEndEditing notification.
        stringValue = url.map(Self.label) ?? ""
        cell?.isScrollable = false
        lineBreakMode = .byTruncatingTail
        superview?.needsDisplay = true
    }

    /// Electron's address rules, limited to HTTP(S). Other schemes resolve to nil.
    static func resolve(_ text: String) -> URL? {
        let value = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !value.isEmpty else { return nil }
        func matches(_ pattern: String) -> Bool {
            value.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
        }
        let address: String
        if matches(#"^[\w.-]+:\d+(?:[/?#]|$)"#) || matches(#"^localhost(?:[/?#]|$)"#) {
            address = (matches(#"^(?:localhost|127\.0\.0\.1)\b"#) ? "http://" : "https://") + value
        } else if matches(#"^[a-z][a-z\d+.-]*:"#) {
            address = value
        } else if !value.contains(where: \.isWhitespace) && value.contains(".") {
            address = "https://" + value
        } else {
            var allowed = CharacterSet.urlQueryAllowed
            allowed.remove(charactersIn: "&+=#")
            guard let query = value.addingPercentEncoding(withAllowedCharacters: allowed) else { return nil }
            address = "https://www.google.com/search?q=" + query
        }
        return URL(string: address).flatMap { $0.isWebLink ? $0 : nil }
    }

    /// The resting address: host and path without scheme, `www.`, query or trailing slash.
    static func label(_ url: URL) -> String {
        guard url.isWebLink, var host = url.host(percentEncoded: true) else { return url.absoluteString }
        if host.lowercased().hasPrefix("www.") { host.removeFirst(4) }
        if let port = url.port { host += ":\(port)" }
        var path = url.path(percentEncoded: false)
        while path.hasSuffix("/") { path.removeLast() }
        return host + path
    }
}
