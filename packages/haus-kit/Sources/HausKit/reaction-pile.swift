import AppKit

/// One actor's reaction on a message. `own` says whether the viewer reacted with the same emoji.
public struct KitReaction {
    public let emoji: String
    public let actorID: String
    public let name: String
    public let own: Bool
    let portrait: @MainActor () -> NSImage?
    public let key: String

    public init(emoji: String, actorID: String, name: String, own: Bool, key: String, portrait: @escaping @MainActor () -> NSImage?) {
        self.emoji = emoji
        self.actorID = actorID
        self.name = name
        self.own = own
        self.portrait = portrait
        self.key = key
    }
}

/// Each actor gets one sticker. Its action always toggles the viewer's own reaction.
@MainActor public final class ReactionPile: NSView {
    public let messageID: String
    public private(set) var stickers: [ReactionButton] = []
    private var keys: Set<String> = []
    private let end: Bool
    private let palette: Palette
    private weak var clip: NSView?
    private let motionAllowed: @MainActor () -> Bool
    private let animate: @MainActor (KitSticker) -> Void
    private let toggleReaction: @MainActor (String) -> Void
    private var area: NSTrackingArea?
    private var hovered = false
    private weak var shown: ReactionButton?
    private var tooltip: KitAnchoredTooltip?
    private var expanded = false
    private var overflowTitles: [String] = []

    public static func messageKey(_ messageID: String) -> String {
        "reaction/\(messageID.utf8.count):\(messageID)"
    }

    public init(
        messageID: String, end: Bool, reactions: [KitReaction], palette: Palette,
        previous: ReactionPile?, animateNew: Bool, clip: NSView,
        motionAllowed: @escaping @MainActor () -> Bool,
        animate: @escaping @MainActor (KitSticker) -> Void,
        toggle: @escaping @MainActor (String) -> Void
    ) {
        self.messageID = messageID
        self.end = end
        self.palette = palette
        self.clip = clip
        self.motionAllowed = motionAllowed
        self.animate = animate
        toggleReaction = toggle
        super.init(frame: .zero)
        clipsToBounds = false
        keys = Set(reactions.map(\.key))
        var arrivals: [(face: KitSticker, seed: String)] = []
        for reaction in reactions.prefix(4) {
            let button = ReactionButton(title: "", target: self, action: #selector(toggleSticker))
            button.actorID = reaction.actorID
            button.emoji = reaction.emoji
            button.setAccessibilityRole(.checkBox)
            button.setAccessibilityValue(reaction.own ? 1 : 0)
            button.actorName = reaction.name
            button.portrait = reaction.portrait
            install(button, title: "\(reaction.emoji) from \(reaction.name)", key: reaction.key)
            let old = previous?.stickers.first { $0.identifier?.rawValue == reaction.key }
            let face = old?.face ?? KitSticker()
            button.face = face
            face.configure(reaction.emoji, palette: palette, index: button.tag)
            addSubview(face)
            if animateNew, previous?.keys.contains(reaction.key) != true {
                arrivals.append((face, "\(messageID):\(reaction.emoji):\(reaction.actorID)"))
            }
        }
        overflowTitles = reactions.dropFirst(4).map { "\($0.emoji) from \($0.name)" }
        if !overflowTitles.isEmpty {
            let button = ReactionButton(title: "+\(overflowTitles.count)", target: self, action: #selector(showMore))
            button.chipFill = palette[.raised]
            button.contentTintColor = palette[.text]
            let title = "\(overflowTitles.count) more, " + overflowTitles.joined(separator: ", ")
            install(button, title: title, key: "\(Self.messageKey(messageID))/overflow")
        }
        setFrameSize(.init(width: width(expanded: false), height: 28))
        place()
        if motionAllowed() {
            for (i, arrival) in arrivals.enumerated() {
                arrival.face.stamp(key: arrival.seed, palette: palette, delay: CGFloat(i) * 0.3)
                animate(arrival.face)
            }
        }
    }

    public required init?(coder: NSCoder) { nil }
    public override var isFlipped: Bool { true }

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let area { removeTrackingArea(area) }
        let next = NSTrackingArea(rect: .zero, options: [.inVisibleRect, .mouseEnteredAndExited, .activeInKeyWindow], owner: self)
        addTrackingArea(next)
        area = next
    }

    public override func mouseEntered(with event: NSEvent) { hovered = true; updateFan() }
    public override func mouseExited(with event: NSEvent) { hovered = false; updateFan() }

    public func updateFan() {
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

    public func updateFaces() {
        let motion = motionAllowed()
        let active = stickers.last(where: { $0.hovered }) ?? stickers.first { window?.firstResponder === $0 }
        for button in stickers {
            guard let face = button.face else { continue }
            let raised = active === button
            face.place(in: button.frame, raised: raised, down: button.isHighlighted, animate: motion)
            if face.animating { animate(face) }
        }
        if active !== shown {
            tooltip?.removeFromSuperview()
            tooltip = nil
            shown = active
            if let active, active.face != nil {
                let portrait = active.portrait()
                    ?? NSImage(systemSymbolName: "person.crop.circle.fill", accessibilityDescription: nil)
                let tip = KitAnchoredTooltip(active.actorName, palette: palette, portrait: portrait)
                addSubview(tip)
                tip.layer?.zPosition = 101
                tooltip = tip
            }
        }
        if let active, let tooltip, let clip {
            tooltip.place(at: active.frame.offsetBy(dx: 0, dy: -6), inside: convert(clip.visibleRect, from: clip))
        }
    }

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

    @objc private func toggleSticker(_ button: ReactionButton) {
        toggleReaction(button.emoji)
    }

    @objc private func showMore(_ sender: ReactionButton) {
        let menu = NSMenu()
        for title in overflowTitles {
            menu.addItem(withTitle: title, action: nil, keyEquivalent: "")
        }
        menu.popUp(positioning: nil, at: .zero, in: sender)
    }
}

@MainActor public final class ReactionButton: NSButton {
    public internal(set) var actorID = ""
    public internal(set) var actorName = ""
    public internal(set) var emoji = ""
    fileprivate var portrait: @MainActor () -> NSImage? = { nil }
    public internal(set) var face: KitSticker?
    public internal(set) var hovered = false
    var chipFill: NSColor?
    private var tracking: NSTrackingArea?

    public override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let next = NSTrackingArea(rect: .zero, options: [.inVisibleRect, .mouseEnteredAndExited, .activeInKeyWindow], owner: self)
        addTrackingArea(next)
        tracking = next
    }

    public override func mouseEntered(with event: NSEvent) { hovered = true; pile?.updateFaces() }
    public override func mouseExited(with event: NSEvent) { hovered = false; pile?.updateFaces() }
    public override func highlight(_ flag: Bool) {
        super.highlight(flag)
        pile?.updateFaces()
    }
    public override var isFlipped: Bool { true }
    public override var acceptsFirstResponder: Bool { true }

    public override func draw(_ dirtyRect: NSRect) {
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

    public override var focusRingMaskBounds: NSRect { chipFill == nil ? bounds : chipBounds }

    public override func drawFocusRingMask() {
        if chipFill == nil { NSBezierPath(rect: bounds).fill() }
        else { KitCorners.path(chipBounds, radius: KitMetrics.radius * 2).fill() }
    }

    public override func becomeFirstResponder() -> Bool {
        guard super.becomeFirstResponder() else { return false }
        pile?.updateFan()
        return true
    }

    public override func resignFirstResponder() -> Bool {
        guard super.resignFirstResponder() else { return false }
        Task { @MainActor [weak self] in self?.pile?.updateFan() }
        return true
    }

    private var pile: ReactionPile? { superview as? ReactionPile }

    private var chipBounds: CGRect {
        let width = min(bounds.width, CGFloat(KitMetrics.labelWidth(title, points: 12)) + KitMetrics.spacing * 3)
        let height = KitMetrics.spacing * 5
        return bounds.insetBy(dx: (bounds.width - width) / 2, dy: (bounds.height - height) / 2)
    }
}
