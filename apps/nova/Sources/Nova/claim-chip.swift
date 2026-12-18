import AppKit
import HausKit
import HausModels
import NovaClient

extension ClaimStatus {
    static let order: [ClaimStatus] = [.todo, .inProgress, .inReview, .done, .closed]

    var label: String {
        switch self {
        case .todo: "Todo"
        case .inProgress: "In progress"
        case .inReview: "In review"
        case .done: "Done"
        case .closed: "Closed"
        }
    }
}

extension ChatMessage {
    /// Nova has no Show claims in chat preference yet, so an Agent's own claim stays hidden.
    var visibleClaim: MessageClaim? {
        claim.flatMap { ClaimVisibility.visibleInChat(origin: $0.origin, showClaimsInChat: false) ? $0 : nil }
    }
}

extension MessageRow {
    static let claimHeight: CGFloat = 28
    var claimHeight: CGFloat { message.posted?.visibleClaim == nil ? 0 : Self.claimHeight }
}

/// The claim chip under a message: number, status disc and assignee. Pressing it edits both.
final class ClaimChip: NSButton {
    let messageID: String
    let claim: MessageClaim
    let assigneeName: String?
    private var muted = NSColor.secondaryLabelColor
    private var knockout = NSColor.windowBackgroundColor
    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }

    static func key(_ messageID: String) -> NSUserInterfaceItemIdentifier {
        .init("claim/\(messageID.utf8.count):\(messageID)")
    }

    init(_ message: ChatMessage, claim: MessageClaim, client: Conversation, palette: Palette) {
        messageID = message.id
        self.claim = claim
        assigneeName = claim.assigneeAgentID.map { id in
            client.sidebar.agents.first { $0.id == id }?.displayName ?? "Captain"
        }
        super.init(frame: .zero)
        title = ""
        isBordered = false
        focusRingType = .exterior
        muted = palette[.muted]
        knockout = palette[.surface]
        identifier = Self.key(message.id)
        setAccessibilityIdentifier(identifier?.rawValue)
        setAccessibilityRole(.button)
        setAccessibilityLabel(summary)
        setAccessibilityHelp("Change the claim’s status or assignee")
        toolTip = summary
        isEnabled = client.selected?.isReadOnly != true
        intrinsicWidth = ceil(contentWidth) + 12
        frame.size = CGSize(width: intrinsicWidth, height: 24)
    }

    private(set) var intrinsicWidth: CGFloat = 0

    required init?(coder: NSCoder) { nil }

    var summary: String {
        ["Claim #\(claim.number)", claim.status.label, assigneeName ?? "Unassigned"].joined(separator: ", ")
    }

    override func keyDown(with event: NSEvent) {
        if isEnabled, event.keyCode == 49 || event.keyCode == 36,
            event.modifierFlags.intersection([.command, .control, .option]).isEmpty {
            performClick(nil)
        } else { super.keyDown(with: event) }
    }

    private var chipFont: NSFont { .systemFont(ofSize: 13, weight: .semibold) }
    private var numberText: String { "Claim #\(claim.number)" }
    private var nameText: String { assigneeName ?? "Unassigned" }

    private var contentWidth: CGFloat {
        let attributes: [NSAttributedString.Key: Any] = [.font: chipFont]
        return (numberText as NSString).size(withAttributes: attributes).width + 6 + 14 + 6
            + (nameText as NSString).size(withAttributes: attributes).width
    }

    override func draw(_ dirtyRect: NSRect) {
        let attributes: [NSAttributedString.Key: Any] = [.font: chipFont, .foregroundColor: muted]
        if isHighlighted || window?.firstResponder === self {
            muted.withAlphaComponent(isHighlighted ? 0.16 : 0.08).setFill()
            KitCorners.path(bounds, radius: KitMetrics.radius * 2).fill()
        }
        var x: CGFloat = 6
        let number = numberText as NSString
        let size = number.size(withAttributes: attributes)
        let y = (bounds.height - size.height) / 2
        number.draw(at: CGPoint(x: x, y: y), withAttributes: attributes)
        x += size.width + 6
        ClaimDisc.draw(claim.status, in: CGRect(x: x, y: (bounds.height - 14) / 2, width: 14, height: 14), color: muted,
            knockout: knockout)
        x += 20
        (nameText as NSString).draw(
            in: CGRect(x: x, y: y, width: max(0, bounds.width - x - 6), height: size.height),
            withAttributes: attributes)
    }

    override var focusRingMaskBounds: NSRect { bounds }
    override func drawFocusRingMask() { KitCorners.path(bounds, radius: KitMetrics.radius * 2).fill() }

    override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        needsDisplay = true
        return true
    }

    override func resignFirstResponder() -> Bool {
        guard super.resignFirstResponder() else { return false }
        needsDisplay = true
        return true
    }
}

extension Transcript {
    @objc func editClaim(_ chip: ClaimChip) {
        guard let surface, surface.activeDialog == nil, chip.isEnabled,
            let claim = surface.client.claim(messageID: chip.messageID) else { return }
        surface.actions.close()
        surface.window?.makeFirstResponder(chip)
        ClaimDialog(claim, assigneeName: chip.assigneeName).open(in: surface)
    }
}

/// The monochrome status disc: an empty ring fills clockwise as work advances.
enum ClaimDisc {
    @MainActor static func draw(_ status: ClaimStatus, in rect: CGRect, color: NSColor, knockout: NSColor) {
        let inner = rect.insetBy(dx: 1, dy: 1)
        let ring = NSBezierPath(ovalIn: inner)
        ring.lineWidth = 1.5
        color.setStroke()
        color.setFill()
        let center = CGPoint(x: inner.midX, y: inner.midY)
        let radius = inner.width / 2 - 2.5
        func wedge(_ fraction: CGFloat) {
            let path = NSBezierPath()
            path.move(to: center)
            path.appendArc(withCenter: center, radius: radius, startAngle: -90, endAngle: -90 + 360 * fraction)
            path.close()
            path.fill()
        }
        switch status {
        case .todo: ring.stroke()
        case .inProgress: ring.stroke(); wedge(0.5)
        case .inReview: ring.stroke(); wedge(0.75)
        case .done, .closed:
            ring.fill()
            let mark = NSBezierPath()
            mark.lineWidth = 1.6
            mark.lineCapStyle = .round
            if status == .done {
                mark.move(to: CGPoint(x: inner.minX + 3.5, y: inner.midY))
                mark.line(to: CGPoint(x: inner.midX - 0.5, y: inner.maxY - 3.5))
                mark.line(to: CGPoint(x: inner.maxX - 3, y: inner.minY + 3.5))
            } else {
                mark.move(to: CGPoint(x: inner.minX + 4, y: inner.minY + 4))
                mark.line(to: CGPoint(x: inner.maxX - 4, y: inner.maxY - 4))
                mark.move(to: CGPoint(x: inner.maxX - 4, y: inner.minY + 4))
                mark.line(to: CGPoint(x: inner.minX + 4, y: inner.maxY - 4))
            }
            knockout.setStroke()
            mark.stroke()
        }
    }
}
