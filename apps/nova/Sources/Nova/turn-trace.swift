import AppKit
import HausModels
import NovaClient

/// The rows of one turn. Rows keep their identity by step key, so an expanded tool,
/// its focus and the reader's place survive every journal update.
@MainActor final class TurnTraceView: NSView {
    private(set) var rows: [String: TurnRow] = [:]
    private(set) var order: [TurnRow] = []
    private(set) var expanded: Set<String> = []
    var toggled: (TurnRow) -> Void = { _ in }

    override var isFlipped: Bool { true }

    override init(frame: NSRect) {
        super.init(frame: frame)
        setAccessibilityElement(true)
        setAccessibilityRole(.list)
        setAccessibilityLabel("Turn activity")
    }

    required init?(coder: NSCoder) { nil }

    var toolButtons: [TurnToolButton] { order.compactMap(\.button) }

    /// Applies new steps, touching only rows whose content changed.
    func apply(_ steps: [TurnStep], width: CGFloat) {
        var next: [TurnRow] = []
        var stale = rows
        for step in steps {
            let row = stale.removeValue(forKey: step.key) ?? makeRow(step)
            row.update(step)
            rows[step.key] = row
            next.append(row)
        }
        for (key, row) in stale {
            row.removeFromSuperview()
            rows[key] = nil
            expanded.remove(key)
        }
        order = next
        layoutRows(width: width)
    }

    func layoutRows(width: CGFloat) {
        var y: CGFloat = 4
        for row in order {
            let height = row.measure(width: width)
            row.frame = CGRect(x: 0, y: y, width: width, height: height)
            y += height + 2
        }
        setFrameSize(CGSize(width: width, height: y + 8))
        setAccessibilityChildren(order)
    }

    func toggle(_ row: TurnRow) {
        guard let key = row.step?.key else { return }
        if expanded.remove(key) == nil { expanded.insert(key) }
        row.expanded = expanded.contains(key)
        toggled(row)
    }

    func move(from button: TurnToolButton, by offset: Int) {
        let buttons = toolButtons
        guard let index = buttons.firstIndex(where: { $0 === button }) else { return }
        let target = buttons[max(0, min(buttons.count - 1, index + offset))]
        guard target !== button, window?.makeFirstResponder(target) == true else { return }
        target.superview?.scrollToVisible(target.frame.insetBy(dx: 0, dy: -8))
    }

    private func makeRow(_ step: TurnStep) -> TurnRow {
        let row = TurnRow(step)
        row.button?.trace = self
        addSubview(row)
        return row
    }
}

@MainActor final class TurnRow: NSView {
    private(set) var step: TurnStep?
    let button: TurnToolButton?
    let body = NSTextField(wrappingLabelWithString: "")
    var expanded = false {
        didSet {
            guard expanded != oldValue else { return }
            body.isHidden = !expanded
            button?.expanded = expanded
        }
    }

    override var isFlipped: Bool { true }

    init(_ step: TurnStep) {
        if case .tool = step.kind { button = TurnToolButton() } else { button = nil }
        super.init(frame: .zero)
        identifier = .init("turn." + step.key)
        setAccessibilityElement(true)
        setAccessibilityRole(.group)
        body.isSelectable = true
        body.allowsDefaultTighteningForTruncation = false
        if let button {
            addSubview(button)
            body.font = .monospacedSystemFont(ofSize: NSFont.smallSystemFontSize, weight: .regular)
            body.textColor = .secondaryLabelColor
            body.isHidden = true
            body.setAccessibilityLabel("Evidence")
        } else {
            body.font = .systemFont(ofSize: NSFont.systemFontSize - 1)
            body.textColor = .secondaryLabelColor
        }
        addSubview(body)
    }

    required init?(coder: NSCoder) { nil }

    func update(_ next: TurnStep) {
        guard next != step else { return }
        step = next
        if body.stringValue != next.detail { body.stringValue = next.detail }
        if let button {
            button.show(next)
            setAccessibilityLabel(button.title)
        } else {
            setAccessibilityLabel(next.title)
        }
    }

    func measure(width: CGFloat) -> CGFloat {
        let inset: CGFloat = button == nil ? 10 : 30
        var y: CGFloat = 2
        if let button {
            button.frame = CGRect(x: 4, y: y, width: width - 8, height: 24)
            y += 26
        }
        if !body.isHidden {
            let textWidth = max(40, width - inset - 10)
            let bounds = CGRect(x: 0, y: 0, width: textWidth, height: .greatestFiniteMagnitude)
            let height = ceil(body.cell?.cellSize(forBounds: bounds).height ?? 0)
            body.frame = CGRect(x: inset, y: y + 2, width: textWidth, height: height)
            y += height + 8
        }
        return y
    }
}

/// A tool call's disclosure header. Space or Return toggles its evidence and the arrow
/// keys walk between tool calls.
@MainActor final class TurnToolButton: NSButton {
    weak var trace: TurnTraceView?
    var expanded = false { didSet { if expanded != oldValue { render() } } }
    private var status = "Completed"

    init() {
        super.init(frame: .zero)
        isBordered = false
        setButtonType(.momentaryChange)
        alignment = .left
        imagePosition = .imageLeading
        imageHugsTitle = true
        lineBreakMode = .byTruncatingTail
        font = .systemFont(ofSize: NSFont.systemFontSize - 1)
        focusRingType = .default
        target = self
        action = #selector(activate)
        setAccessibilityRole(.disclosureTriangle)
        render()
    }

    required init?(coder: NSCoder) { nil }

    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }

    func show(_ step: TurnStep) {
        guard case .tool(let state) = step.kind else { return }
        status = switch state {
        case .running: "Running"
        case .completed: "Completed"
        case .failed: "Failed"
        case .interrupted: "Interrupted"
        }
        if title != step.title { title = step.title }
        identifier = .init("turn.tool." + String(step.key.dropFirst(5)))
        setAccessibilityIdentifier(identifier?.rawValue)
        render()
    }

    override func keyDown(with event: NSEvent) {
        switch event.keyCode {
        case 49, 36, 76: performClick(nil)
        case 125: trace?.move(from: self, by: 1)
        case 126: trace?.move(from: self, by: -1)
        default: super.keyDown(with: event)
        }
    }

    @objc private func activate() {
        guard let row = superview as? TurnRow else { return }
        trace?.toggle(row)
    }

    private func render() {
        let symbol = expanded ? "chevron.down" : "chevron.right"
        image = NSImage(systemSymbolName: symbol, accessibilityDescription: nil)?
            .withSymbolConfiguration(.init(pointSize: 10, weight: .semibold))
        contentTintColor = status == "Failed" ? .systemRed : .labelColor
        setAccessibilityLabel(title)
        setAccessibilityValue(expanded ? 1 : 0)
        setAccessibilityExpanded(expanded)
        setAccessibilityHelp(status)
    }
}
