import AppKit
import HausKit
import HausModels
import NovaClient

/// Each actor gets one sticker. Its action always toggles the viewer's own reaction.
final class ReactionPile: NSView {
    let messageID: String
    private weak var surface: Surface?
    private var keys: Set<String> = []
    private let end: Bool
    private var area: NSTrackingArea?
    private var hovered = false
    private weak var shown: ReactionButton?
    private var tooltip: KitAnchoredTooltip?
    private var expanded = false
    private var overflowTitles: [String] = []
    private(set) var stickers: [ReactionButton] = []

    init(_ message: ChatMessage, surface: Surface, palette: Palette, previous: MessageDecorations?) {
        let client = surface.client
        let viewer = client.viewerID
        messageID = message.id
        self.surface = surface
        end = message.author.person
        super.init(frame: .zero)
        clipsToBounds = false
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
                return (emoji: group.emoji, actorID: actor.id, own: own, name: name, avatar: author?.avatar, key: key)
            }
        }
        keys = Set(pairs.map(\.key))
        var arrivals: [(face: KitSticker, seed: String)] = []
        for (emoji, id, own, name, avatar, key) in pairs.prefix(4) {
            let button = ReactionButton(title: "", target: self, action: #selector(toggle))
            button.actorID = id
            button.emoji = emoji
            button.setAccessibilityRole(.checkBox)
            button.setAccessibilityValue(own ? 1 : 0)
            button.actorName = name
            button.avatar = avatar
            install(button, title: "\(emoji) from \(name)", key: key)
            let old = previous?.reactions?.stickers.first { $0.identifier?.rawValue == key }
            let face = old?.face ?? KitSticker()
            button.face = face
            face.configure(emoji, palette: palette, index: button.tag)
            addSubview(face)
            if let previous, previous.reactions?.keys.contains(key) != true {
                arrivals.append((face, "\(message.id):\(emoji):\(id)"))
            }
        }
        overflowTitles = pairs.dropFirst(4).map { "\($0.emoji) from \($0.name)" }
        if !overflowTitles.isEmpty {
            let button = ReactionButton(title: "+\(overflowTitles.count)", target: self, action: #selector(showMore))
            button.chipFill = palette[.raised]
            button.contentTintColor = palette[.text]
            let title = "\(overflowTitles.count) more, " + overflowTitles.joined(separator: ", ")
            install(button, title: title, key: "\(messageKey)/overflow")
        }
        setFrameSize(.init(width: width(expanded: false), height: 28))
        place()
        if surface.motionAllowed || surface.transcript.manualStamps {
            for (i, arrival) in arrivals.enumerated() {
                arrival.face.stamp(key: arrival.seed, palette: palette, delay: CGFloat(i) * 0.3)
                surface.transcript.animate(arrival.face)
            }
        }
    }

    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }

    private func install(_ button: ReactionButton, title: String, key: String) {
        button.tag = stickers.count
        button.identifier = .init(key)
        if button.emoji.isEmpty { button.toolTip = title }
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
        guard open != expanded else { updateFaces(); return }
        expanded = open
        let w = width(expanded: expanded)
        let change = w - frame.width
        if end { frame.origin.x -= change }
        frame.size.width = w
        if end {
            for sticker in stickers { sticker.face?.frame.origin.x += change }
        }
        place()
    }

    private func width(expanded: Bool) -> CGFloat {
        let step: CGFloat = expanded ? 30 : 19
        let base = CGFloat(stickers.count) * step + (expanded ? 18 : 13)
        let last = stickers.last.map { CGFloat($0.tag) * step + 3 + $0.frame.width } ?? 0
        return max(base, last)
    }

    private func place() {
        let step: CGFloat = expanded ? 30 : 19
        for button in stickers {
            let origin = CGPoint(x: CGFloat(button.tag) * step + (button.face == nil ? 3 : 0), y: 2)
            button.setFrameOrigin(origin)
        }
        updateFaces()
    }

    func updateFaces() {
        guard let surface else { return }
        let active = stickers.last(where: { $0.hovered }) ?? stickers.first { window?.firstResponder === $0 }
        for button in stickers {
            guard let face = button.face else { continue }
            let raised = active === button
            face.place(in: button.frame, raised: raised, down: button.isHighlighted, animate: surface.motionAllowed || surface.transcript.manualStamps)
            if face.animating { surface.transcript.animate(face) }
        }
        if active !== shown {
            tooltip?.removeFromSuperview()
            tooltip = nil
            shown = active
            if let active, active.face != nil {
                let avatar = active.avatar.flatMap { surface.transcript.media.images[$0] }
                    ?? surface.scene.portrait(active.actorID)
                    ?? NSImage(systemSymbolName: "person.crop.circle.fill", accessibilityDescription: nil)
                let tip = KitAnchoredTooltip(active.actorName, palette: Palette(surface.scene), portrait: avatar)
                addSubview(tip)
                tip.layer?.zPosition = 101
                tooltip = tip
            }
        }
        if let active, let tooltip {
            let clip = surface.transcript.view
            tooltip.place(at: active.frame.offsetBy(dx: 0, dy: -6), inside: convert(clip.visibleRect, from: clip))
        }
    }

    @objc private func toggle(_ button: ReactionButton) {
        surface?.client.toggleReaction(messageID: messageID, emoji: button.emoji)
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
    var actorName = ""
    var avatar: String?
    var emoji = ""
    var chipFill: NSColor?
    var face: KitSticker?
    var hovered = false
    private var tracking: NSTrackingArea?

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let next = NSTrackingArea(rect: .zero, options: [.inVisibleRect, .mouseEnteredAndExited, .activeInKeyWindow], owner: self)
        addTrackingArea(next)
        tracking = next
    }

    override func mouseEntered(with event: NSEvent) { hovered = true; (superview as? ReactionPile)?.updateFaces() }
    override func mouseExited(with event: NSEvent) { hovered = false; (superview as? ReactionPile)?.updateFaces() }
    override func highlight(_ flag: Bool) {
        super.highlight(flag)
        (superview as? ReactionPile)?.updateFaces()
    }
    override var isFlipped: Bool { true }
    override var acceptsFirstResponder: Bool { true }

    override func draw(_ dirtyRect: NSRect) {
        if let chipFill {
            chipFill.setFill()
            KitCorners.path(chipBounds, radius: KitMetrics.radius * 2).fill()
            let label = title as NSString
            let attributes: [NSAttributedString.Key: Any] = [
                .font: NSFont.systemFont(ofSize: 12, weight: .medium),
                .foregroundColor: contentTintColor ?? .labelColor,
            ]
            let size = label.size(withAttributes: attributes)
            label.draw(at: .init(x: chipBounds.midX - size.width / 2, y: chipBounds.midY - size.height / 2),
                       withAttributes: attributes)
        }
    }

    private var chipBounds: CGRect {
        let width = min(bounds.width, CGFloat(KitMetrics.labelWidth(title, points: 12)) + KitMetrics.spacing * 3)
        let height = KitMetrics.spacing * 5
        return bounds.insetBy(dx: (bounds.width - width) / 2, dy: (bounds.height - height) / 2)
    }

    override var focusRingMaskBounds: NSRect { chipFill == nil ? bounds : chipBounds }

    override func drawFocusRingMask() {
        if chipFill == nil { NSBezierPath(rect: bounds).fill() }
        else { KitCorners.path(chipBounds, radius: KitMetrics.radius * 2).fill() }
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

extension Transcript {
    func animate(_ face: KitSticker) {
        guard !movingStickers.contains(face) else { return }
        movingStickers.append(face)
        if !updating { surface?.updateMotion() }
    }

    func advanceStickers(by delta: CGFloat?) {
        guard !movingStickers.isEmpty else { return }
        for face in movingStickers {
            if let delta { face.advance(by: delta) } else { face.finish() }
        }
        movingStickers.removeAll { !$0.animating }
    }
}
