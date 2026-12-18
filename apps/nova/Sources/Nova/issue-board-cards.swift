import AppKit
import NovaClient

/// One Issue on the board. Option-Left and Option-Right move it to the neighbouring
/// status, the keyboard equivalent of dragging the card to another column.
@MainActor final class IssueCardButton: NSButton {
    let issueID: String
    weak var board: IssueBoard?

    init(issueID: String, board: IssueBoard) {
        self.issueID = issueID
        self.board = board
        super.init(frame: .zero)
        setButtonType(.pushOnPushOff)
        bezelStyle = .flexiblePush
        alignment = .left
        cell?.wraps = true
        cell?.lineBreakMode = .byClipping
        identifier = .init("issue.card." + issueID)
        setAccessibilityIdentifier(identifier?.rawValue)
        target = board
        action = #selector(IssueBoard.chooseCard(_:))
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }
    override var acceptsFirstResponder: Bool { true }
    override var canBecomeKeyView: Bool { !isHiddenOrHasHiddenAncestor }

    /// The two lines the card draws, each clipped to fit one line of the card.
    private(set) var lines: [String] = []
    private var face: (code: String, title: String, assignee: String, tasks: String)?
    private static let fonts = [
        NSFont.systemFont(ofSize: NSFont.systemFontSize, weight: .medium), NSFont.systemFont(ofSize: NSFont.smallSystemFontSize),
    ]

    func show(_ card: IssueCard, assignee: String, selected: Bool) {
        let tasks = card.taskIDs.count == 1 ? "1 Task" : "\(card.taskIDs.count) Tasks"
        face = (card.code, card.title, assignee, tasks)
        compose()
        state = selected ? .on : .off
        setAccessibilityLabel(card.code + " " + card.title)
        setAccessibilityHelp([card.status.title, assignee, tasks].joined(separator: ", "))
        setAccessibilitySelected(selected)
        toolTip = card.title
    }

    /// True when both lines fit the card's text area without clipping.
    var textFits: Bool {
        let room = lineWidth
        return lines.count == 2 && zip(lines, Self.fonts).allSatisfy { Self.width($0, $1) <= room }
            && attributedTitle.size().height <= bounds.height - 8
    }

    override func setFrameSize(_ size: NSSize) {
        let resized = size.width != frame.width
        super.setFrameSize(size)
        if resized { compose() }
    }

    private var lineWidth: CGFloat { max(bounds.width - 28, 0) }

    private func compose() {
        guard let face else { return }
        let room = bounds.width > 0 ? lineWidth : .greatestFiniteMagnitude
        let tail = "  ·  " + face.tasks
        lines = [
            Self.clip(face.code + "  ", face.title, "", room: room, font: Self.fonts[0]),
            Self.clip("", face.assignee, tail, room: room, font: Self.fonts[1]),
        ]
        let style = NSMutableParagraphStyle()
        style.lineBreakMode = .byClipping
        let title = NSMutableAttributedString(string: lines[0] + "\n", attributes: [.font: Self.fonts[0], .paragraphStyle: style])
        title.append(NSAttributedString(string: lines[1], attributes: [
            .font: Self.fonts[1], .foregroundColor: NSColor.secondaryLabelColor, .paragraphStyle: style,
        ]))
        attributedTitle = title
    }

    /// Shortens the middle text with an ellipsis until lead, text and tail fit in one line.
    private static func clip(_ lead: String, _ text: String, _ tail: String, room: CGFloat, font: NSFont) -> String {
        guard width(lead + text + tail, font) > room else { return lead + text + tail }
        var low = 0, high = text.count
        while low < high {
            let mid = (low + high + 1) / 2
            if width(lead + String(text.prefix(mid)) + "…" + tail, font) <= room { low = mid } else { high = mid - 1 }
        }
        return lead + String(text.prefix(low)) + "…" + tail
    }

    private static func width(_ text: String, _ font: NSFont) -> CGFloat {
        (text as NSString).size(withAttributes: [.font: font]).width
    }

    override func keyDown(with event: NSEvent) {
        let flags = event.modifierFlags.intersection(.deviceIndependentFlagsMask)
        guard flags.subtracting([.numericPad, .function]) == .option,
            [123, 124].contains(event.keyCode), let board
        else { return super.keyDown(with: event) }
        board.shift(issueID, by: event.keyCode == 123 ? -1 : 1)
    }
}

/// A status column: its heading and a scrolling stack of cards.
@MainActor final class IssueColumn {
    let status: IssueStatus
    let heading = NSTextField(labelWithString: "")
    let scroll = NSScrollView()
    let stack = IssueColumnStack()

    init(_ status: IssueStatus, in parent: NSView) {
        self.status = status
        heading.font = .systemFont(ofSize: NSFont.smallSystemFontSize, weight: .semibold)
        heading.textColor = .secondaryLabelColor
        heading.setAccessibilityElement(false)
        scroll.drawsBackground = false
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.documentView = stack
        stack.setAccessibilityElement(true)
        stack.setAccessibilityRole(.list)
        parent.addSubview(heading)
        parent.addSubview(scroll)
    }

    func show(count: Int) {
        heading.stringValue = status.title + "  " + String(count)
        stack.setAccessibilityLabel("\(status.title) issues")
        stack.setAccessibilityHelp(count == 1 ? "1 Issue" : "\(count) Issues")
    }

    func place(_ frame: CGRect) {
        heading.frame = CGRect(x: frame.minX + 4, y: frame.minY, width: frame.width - 8, height: 18)
        scroll.frame = CGRect(x: frame.minX, y: frame.minY + 24, width: frame.width, height: frame.height - 24)
        let cards = stack.subviews
        let height = max(scroll.contentSize.height, CGFloat(cards.count) * 60)
        stack.frame = CGRect(x: 0, y: 0, width: scroll.contentSize.width, height: height)
        for (index, card) in cards.enumerated() {
            card.frame = CGRect(x: 2, y: CGFloat(index) * 60 + 2, width: stack.bounds.width - 4, height: 54)
        }
    }

    func remove() {
        heading.removeFromSuperview()
        scroll.removeFromSuperview()
    }
}

/// Board controls take keyboard focus like the rest of Nova, with or without Full Keyboard Access.
final class IssueMenu: NSPopUpButton {
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }
}

final class IssueBoardButton: NSButton {
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }
}

final class IssueColumnStack: NSView {
    override var isFlipped: Bool { true }
}

final class IssueBoardContent: NSView {
    override var isFlipped: Bool { true }
}
