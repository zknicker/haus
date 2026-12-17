import AppKit
import HausKit
import HausModels
import NovaClient

/// Each actor gets one sticker. Its action always toggles the viewer's own reaction.
final class ReactionPile: NSView {
    let messageID: String
    private weak var client: Conversation?
    private let end: Bool
    private var area: NSTrackingArea?
    private var hovered = false
    private var expanded = false
    private var overflowTitles: [String] = []
    private(set) var stickers: [ReactionButton] = []

    init(_ message: ChatMessage, viewer: String?, client: Conversation) {
        messageID = message.id
        self.client = client
        end = message.author.person
        super.init(frame: .zero)
        let messageKey = "reaction/\(message.id.utf8.count):\(message.id)"
        let pairs = message.reactions.flatMap { group in
            let own = group.actors.contains { $0.kind == .human && $0.id == viewer }
            return group.actors.map { actor in
                let author = client.messages?.first {
                    $0.author.id == actor.id && $0.author.kind.rawValue == actor.kind.rawValue
                }?.author
                let isViewer = actor.kind == .human && actor.id == viewer
                let name = isViewer ? "You" : author?.profileName ?? actor.handle ?? "Someone"
                let key = "\(messageKey)/\(actor.kind.rawValue)/\(actor.id.utf8.count):\(actor.id)/\(group.emoji)"
                return (emoji: group.emoji, actorID: actor.id, own: own, title: "\(group.emoji) from \(name)", key: key)
            }
        }
        for (emoji, id, own, title, key) in pairs.prefix(4) {
            let button = ReactionButton(title: "", target: self, action: #selector(toggle))
            button.actorID = id
            button.emoji = emoji
            button.setAccessibilityRole(.checkBox)
            button.setAccessibilityValue(own ? 1 : 0)
            install(button, title: title, key: key)
        }
        overflowTitles = pairs.dropFirst(4).map(\.title)
        if !overflowTitles.isEmpty {
            let button = ReactionButton(title: "+\(overflowTitles.count)", target: self, action: #selector(showMore))
            let title = "\(overflowTitles.count) more, " + overflowTitles.joined(separator: ", ")
            install(button, title: title, key: "\(messageKey)/overflow")
        }
        setFrameSize(.init(width: CGFloat(stickers.count) * 19 + 13, height: 30))
        place(animated: false)
    }

    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }

    private func install(_ button: ReactionButton, title: String, key: String) {
        button.tag = stickers.count
        button.identifier = .init(key)
        button.toolTip = title
        button.isBordered = false
        button.setAccessibilityLabel(title)
        button.frame.size = .init(width: button.emoji.isEmpty ? 34 : 24, height: 24)
        button.focusRingType = .exterior
        addSubview(button)
        stickers.append(button)
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let area { removeTrackingArea(area) }
        let next = NSTrackingArea(rect: .zero, options: [.inVisibleRect, .mouseEnteredAndExited, .activeInKeyWindow], owner: self)
        addTrackingArea(next)
        area = next
    }

    override func mouseEntered(with event: NSEvent) { hovered = true; updateFan() }
    override func mouseExited(with event: NSEvent) { hovered = false; updateFan() }

    func updateFan() {
        let open = hovered || stickers.contains { window?.firstResponder === $0 }
        guard open != expanded else { return }
        expanded = open
        let w = CGFloat(stickers.count) * (expanded ? 30 : 19) + (expanded ? 18 : 13)
        let change = w - frame.width
        if end { frame.origin.x -= change }
        frame.size.width = w
        if end { for sticker in stickers { sticker.frame.origin.x += change } }
        place(animated: !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion)
    }

    private func place(animated: Bool) {
        let step: CGFloat = expanded ? 30 : 19
        NSAnimationContext.runAnimationGroup { context in
            context.duration = 0.35
            context.timingFunction = .init(controlPoints: 0.3, 1.5, 0.5, 1)
            for button in stickers {
                let origin = CGPoint(x: CGFloat(button.tag) * step + 3, y: 2)
                if animated { button.animator().setFrameOrigin(origin) } else { button.setFrameOrigin(origin) }
            }
        }
    }

    @objc private func toggle(_ button: ReactionButton) {
        client?.toggleReaction(messageID: messageID, emoji: button.emoji)
    }

    @objc private func showMore(_ sender: ReactionButton) {
        let menu = NSMenu()
        for title in overflowTitles {
            menu.addItem(withTitle: title, action: nil, keyEquivalent: "")
        }
        menu.popUp(positioning: nil, at: .zero, in: sender)
    }
}

final class ReactionButton: NSButton {
    var actorID = ""
    var emoji = ""
    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }

    override func draw(_ dirtyRect: NSRect) {
        if emoji.isEmpty { super.draw(dirtyRect); return }
        KitSticker.draw(emoji, in: bounds, index: tag, pressed: isHighlighted)
    }

    override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        (superview as? ReactionPile)?.updateFan()
        return true
    }

    override func resignFirstResponder() -> Bool {
        guard super.resignFirstResponder() else { return false }
        Task { @MainActor [weak self] in (self?.superview as? ReactionPile)?.updateFan() }
        return true
    }
}
