import AppKit

final class ConversationBody: KitMessageText {
    var id: Int = 0
    override var keyboardMessage: (id: String, range: NSRange)? {
        (String(id), NSRange(location: 0, length: textStorage?.length ?? 0))
    }

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 48, let live = messageHost as? GalleryConversation {
            if event.modifierFlags.contains(.shift) {
                live.gallery?.focus(live.gallery?.scene.controls.first { $0.action == .trigger })
            } else { live.gallery?.focusComposer() }
            return
        }
        if let live = messageHost as? GalleryConversation, selectedRange().length == 0,
            event.modifierFlags.intersection([.shift, .control, .command, .option]).isEmpty,
            event.keyCode == 125 || event.keyCode == 126 {
            live.moveMessage(id, by: event.keyCode == 125 ? 1 : -1)
            return
        }
        super.keyDown(with: event)
    }
}

@MainActor final class ConversationRowView: NSView {
    let row: ConversationRow
    let body = ConversationBody(frame: .zero)
    private let name = NSTextField(labelWithString: "")
    private let background = NSView()
    private let avatar = NSImageView()
    private(set) var quote: KitMessageQuote?
    private var rowAppearance: (Int32, CGFloat, Bool)?
    private(set) var reactions: [String] = []
    private(set) var pile: ReactionPile?
    override var isFlipped: Bool { true }
    var bubble: CGRect { body.frame.offsetBy(dx: frame.minX, dy: frame.minY) }

    init(_ row: ConversationRow, in live: GalleryConversation) {
        self.row = row
        super.init(frame: .zero)
        clipsToBounds = false
        body.messageHost = live
        body.id = row.id
        body.clipboard = { [weak live] in live?.actions.clipboard() ?? .general }
        body.isEditable = false
        body.isSelectable = true
        body.drawsBackground = false
        body.focusRingType = .none
        body.textContainer?.lineFragmentPadding = 0
        body.textContainer?.widthTracksTextView = true
        body.setAccessibilityLabel(row.author ?? "You")
        body.setAccessibilityHelp("Control-Return for message options.")
        background.wantsLayer = true
        background.layer?.cornerCurve = .circular
        name.stringValue = row.author ?? ""
        name.setAccessibilityElement(false)
        avatar.image = NSImage(named: "blippy")
        avatar.setAccessibilityElement(false)
        avatar.wantsLayer = true
        avatar.layer?.cornerRadius = KitMetrics.identityRadius(for: 28)
        avatar.layer?.cornerCurve = .continuous
        avatar.layer?.masksToBounds = true
        addSubview(avatar)
        addSubview(name)
        addSubview(background)
        addSubview(body)
        if let id = row.replyID, let original = live.views[id]?.row {
            let button = KitMessageQuote(text: original.text, author: original.author ?? "You",
                id: String(row.id), target: self, action: #selector(reveal))
            quote = button
            addSubview(button)
        }
    }

    required init?(coder: NSCoder) { nil }

    @objc private func reveal() {
        if let id = row.replyID { (body.messageHost as? GalleryConversation)?.reveal(id) }
    }

    func toggle(_ emoji: String, in live: GalleryConversation) {
        if let index = reactions.firstIndex(of: emoji) { reactions.remove(at: index) }
        else { reactions.append(emoji) }
        rebuildPile(in: live, animate: true)
    }

    private func rebuildPile(in live: GalleryConversation, animate: Bool) {
        let previous = pile
        previous?.removeFromSuperview()
        guard !reactions.isEmpty else { pile = nil; return }
        let id = String(row.id)
        let items = reactions.map {
            KitReaction(emoji: $0, actorID: "viewer", name: "You", own: true,
                        key: ReactionPile.messageKey(id) + "/" + $0) { NSImage(named: "owner") }
        }
        let next = ReactionPile(messageID: id, end: row.author == nil, reactions: items,
            palette: live.palette, previous: previous, animateNew: animate, clip: live.scroll.contentView,
            motionAllowed: { [weak live] in live?.motionAllowed == true || live?.gallery?.reviewStamps == true },
            animate: { [weak live] in live?.animate($0) },
            toggle: { [weak live] in live?.react(to: id, emoji: $0) })
        // Stamp particles and the lifted face must clear adjacent text as well as other stickers.
        live.scroll.documentView?.addSubview(next)
        pile = next
    }

    func fit(width: CGFloat, named: Bool, palette: Palette) -> CGFloat {
        let mine = row.author == nil
        let padX = KitMetrics.bubbleX, padY = KitMetrics.bubbleY
        let style = (body.messageHost?.messageLight ?? 0, palette.fonts[0].pointSize,
                     NSWorkspace.shared.accessibilityDisplayShouldIncreaseContrast)
        if rowAppearance.map({ $0 != style }) ?? true {
            rowAppearance = style
            let text = NSMutableAttributedString(attributedString: inlineMarkdown(row.text, palette: palette))
            let ink = palette[mine ? .on_accent : .text]
            text.addAttribute(.foregroundColor, value: ink, range: NSRange(location: 0, length: text.length))
            body.linkTextAttributes = [.foregroundColor: mine ? ink : palette[.accent_text],
                                       .underlineStyle: NSUnderlineStyle.single.rawValue, .cursor: NSCursor.pointingHand]
            body.textStorage?.setAttributedString(text)
            if pile != nil, let live = body.messageHost as? GalleryConversation { rebuildPile(in: live, animate: false) }
        }
        name.font = palette.fonts[2]
        name.textColor = palette[.accent_text]
        let limit = max(1, min(width * 0.78, 560) - 2 * padX)
        let text = body.attributedString().boundingRect(with: CGSize(width: limit, height: .greatestFiniteMagnitude),
                                                       options: [.usesLineFragmentOrigin, .usesFontLeading])
        let showsName = named && !mine
        avatar.isHidden = !showsName
        name.isHidden = !showsName
        avatar.frame = CGRect(x: 0, y: 22, width: 28, height: 28)
        name.frame = CGRect(x: 36 + padX, y: 0, width: width - 36 - padX, height: 18)
        var top: CGFloat = showsName ? 22 : 0
        if quote != nil { top += KitMessageQuote.height }
        let w = ceil(min(limit, text.width)) + 2 * padX
        let h = max(2 * KitMetrics.bubbleRadius, ceil(text.height) + 2 * padY)
        let box = CGRect(x: mine ? width - w : 36, y: top, width: w, height: h)
        background.frame = box
        background.layer?.cornerRadius = min(KitMetrics.bubbleRadius, h / 2)
        background.layer?.backgroundColor = palette[mine ? .accent : .agent_bubble].cgColor
        body.frame = box
        body.textContainerInset = CGSize(width: padX, height: (h - ceil(text.height)) / 2)
        quote?.apply(palette)
        quote?.place(above: box, trailing: mine, width: width)
        return box.maxY + (pile?.frame.height ?? 0)
    }
}
