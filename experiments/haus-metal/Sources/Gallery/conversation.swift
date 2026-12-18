import AppKit

/// Local messages in the same native scroll view as the Nova transcript.
@MainActor final class GalleryConversation: NSView {
    let scroll = KitMessageScrollView()
    let latest = KitLatestMessageButton()
    let generation: Int
    private(set) var rows: [ConversationRow]
    private let document = Transcript()
    private var views: [Int: ConversationRowView] = [:]
    private var trigger: Int32
    private var sends: Int32
    private var pages = 0
    private var replies = 0
    private var chatAppearance: (Int32, CGFloat, Bool)?
    private var updating = false
    private var reduceMotion = false
    private var palette: Palette

    override var isFlipped: Bool { true }

    init(_ scene: Scene) {
        generation = scene.generation
        trigger = scene.state.trigger
        sends = scene.state.sent
        palette = Palette(scene)
        rows = ConversationFixture.recent
        super.init(frame: .zero)
        scroll.documentView = document
        addSubview(scroll)
        latest.target = self
        latest.action = #selector(jump)
        addSubview(latest)
        scroll.onViewportChange = { [weak self] in self?.updateLatest() }
        setAccessibilityElement(true)
        setAccessibilityRole(.group)
        setAccessibilityLabel("Conversation with Blippy")
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    /// Lays out for the card and applies the scene's requests since the last call.
    func place(_ frame: CGRect, in scene: Scene) {
        reduceMotion = !scene.motionEnabled
        let next = (scene.light, scene.textScale, scene.highContrast)
        if chatAppearance.map({ $0 != next }) ?? true || frame.width != self.frame.width {
            chatAppearance = next
            palette = Palette(scene)
            latest.apply(palette)
            update(instant: true) {
                self.frame = frame
                scroll.frame = bounds
            }
        } else if self.frame != frame {
            self.frame = frame
            scroll.fitViewport(bounds, following: scroll.followsEnd)
        }
        let side = KitMetrics.smallButton
        latest.frame = CGRect(x: bounds.midX - side/2, y: bounds.maxY - side - 16, width: side, height: side)
        if scene.state.trigger != trigger {
            trigger = scene.state.trigger
            receive()
        }
        if scene.state.step > pages { loadEarlier() }
        if scene.state.sent > sends {
            sends = scene.state.sent
            send(scene.submitted)
        }
    }

    func receive() {
        let text = ConversationFixture.replies[replies % ConversationFixture.replies.count]
        replies += 1
        update { rows.append(ConversationRow(id: nextID, author: "Blippy", text: text)) }
    }

    func loadEarlier() {
        guard let page = ConversationFixture.page(pages, after: rows.first?.id ?? 0) else { return }
        pages += 1
        update(instant: true) { rows.insert(contentsOf: page, at: 0) }
    }

    func send(_ text: String) {
        update(send: true) { rows.append(ConversationRow(id: nextID, author: nil, text: text)) }
    }

    @objc func jump() {
        scroll.followEnd(reduceMotion ? .instant : .jump)
        updateLatest()
    }

    private var nextID: Int { (rows.map(\.id).max() ?? 0) + 1 }

    private func update(send: Bool = false, instant: Bool = false, _ change: () -> Void) {
        let follow = scroll.followsEnd
        let top = scroll.contentView.bounds.minY
        let anchor = rows.lazy.compactMap { self.views[$0.id] }.first { $0.frame.maxY > top }
        let offset = (anchor?.frame.minY ?? top) - top
        updating = true
        change()
        layoutRows()
        if follow || send {
            scroll.followEnd(follow && !instant && !reduceMotion ? .arrival : .instant)
        } else {
            scroll.restoreTop((anchor?.frame.minY ?? top) - offset)
        }
        updating = false
        updateLatest()
    }

    private func updateLatest() {
        guard !updating else { return }
        latest.show(!scroll.followsEnd, animated: !reduceMotion)
    }

    private func layoutRows() {
        let width = scroll.contentSize.width
        let inset: CGFloat = 16
        var y = inset
        for (index, row) in rows.enumerated() {
            let view = views[row.id] ?? ConversationRowView(row)
            if view.superview == nil { document.addSubview(view) }
            views[row.id] = view
            let grouped = index > 0 && rows[index - 1].author == row.author
            if index > 0 { y += grouped ? 4 : 14 }
            let height = view.fit(width: width - 2 * inset, named: !grouped, palette: palette)
            view.frame = CGRect(x: inset, y: y, width: width - 2 * inset, height: height)
            y += height
        }
        document.frame = CGRect(x: 0, y: 0, width: width, height: max(y + inset, scroll.contentSize.height))
    }
}

struct ConversationRow: Equatable {
    let id: Int
    /// Nil is the person using Gallery.
    let author: String?
    let text: String
}

/// Local rows for the Live example. Earlier pages use negative ids so they never collide.
enum ConversationFixture {
    static let pageSize = 8
    static let recent: [ConversationRow] = lines([
        (nil, "Morning! Can you pick up the sidebar unread work today?"),
        ("Blippy", "On it. I’ll start with the badge counts in the Inbox row."),
        ("Blippy", "Quick question first: should muted channels show a dot or nothing at all?"),
        (nil, "Nothing. Muted means quiet until someone mentions you."),
        ("Blippy", "Got it. Mentions in a muted channel still get the red count."),
        (nil, "Yes, and keep DMs counted even when the window is in the background."),
        ("Blippy", "I traced the counts to the read marker. It only moved when the transcript scrolled to the very last row, so a tall final message left the chat unread."),
        ("Blippy", "The fix marks a message read once its top edge is visible for half a second."),
        (nil, "Nice. Does that hold up when a long reply streams in?"),
        ("Blippy", "It does. Streaming grows the last row, and the marker waits until the reply settles."),
        (nil, "What about switching chats quickly?"),
        ("Blippy", "Switching cancels the pending mark, so skimming past a channel doesn’t clear it."),
        ("Blippy", "I added tests for both: a streamed reply and a quick switch."),
        (nil, "Great. Can you post a screenshot of the new badges?"),
        ("Blippy", "Here’s the plan for the screenshot: Inbox with three unread DMs, one muted channel with a mention, and the Project list collapsed."),
        (nil, "Perfect. Ship it once the tests are green."),
        ("Blippy", "Tests are green. I’m opening the pull request now."),
        ("Blippy", "The unread badges are in."),
    ], from: 1)
    static let replies = [
        "The pull request is up with the before and after screenshots.",
        "CI finished. Lint, unit and App e2e are all green.",
        "One reviewer asked whether the half-second delay feels slow. I measured it against reading speed and it lands right after the first line is read, so I kept it. Happy to tune it if it feels sluggish in practice.",
        "Merged. I’ll watch the next release for any reports of chats staying unread.",
    ]
    static let older = [
        "Earlier I sketched three badge styles: a dot, a count, and a count with a cap at 99+.",
        "The count with a cap reads best at small sizes.",
        "Agreed. Use the cap and keep the dot for presence only.",
        "I’ll match the desktop sidebar spacing so the badge doesn’t shift the row titles.",
    ]

    static func page(_ index: Int, after first: Int) -> [ConversationRow]? {
        guard index < 4 else { return nil }
        let rows = (0..<pageSize).map { i -> (String?, String) in
            (i % 3 == 2 ? nil : "Blippy", "\(older[(index + i) % older.count]) (\(4 - index) days ago)")
        }
        return lines(rows, from: min(first, 0) - pageSize)
    }

    private static func lines(_ values: [(String?, String)], from id: Int) -> [ConversationRow] {
        values.enumerated().map { ConversationRow(id: id + $0.offset, author: $0.element.0, text: $0.element.1) }
    }
}

private final class Transcript: NSView {
    override var isFlipped: Bool { true }
}

/// One message: an optional author line over a bubble of selectable text.
@MainActor final class ConversationRowView: NSView {
    let row: ConversationRow
    let body: NSTextField
    private let name = NSTextField(labelWithString: "")
    private let bubble = NSView()
    private let avatar = NSImageView()

    override var isFlipped: Bool { true }

    init(_ row: ConversationRow) {
        self.row = row
        body = NSTextField(wrappingLabelWithString: row.text)
        super.init(frame: .zero)
        body.isSelectable = true
        body.isEditable = false
        body.drawsBackground = false
        body.focusRingType = .none
        body.setAccessibilityLabel(row.author ?? "You")
        bubble.wantsLayer = true
        bubble.layer?.cornerCurve = .circular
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
        addSubview(bubble)
        addSubview(body)
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    func fit(width: CGFloat, named: Bool, palette: Palette) -> CGFloat {
        let mine = row.author == nil
        let padX = KitMetrics.bubbleX, padY = KitMetrics.bubbleY
        body.font = palette.fonts[0]
        body.textColor = palette[mine ? .on_accent : .text]
        name.font = palette.fonts[2]
        name.textColor = palette[.accent_text]
        let limit = max(1, min(width * 0.78, 560) - 2 * padX)
        let text = body.cell?.cellSize(forBounds: CGRect(x: 0, y: 0, width: limit, height: .greatestFiniteMagnitude))
            ?? .zero
        let size = CGSize(width: ceil(min(limit, text.width)), height: ceil(text.height))
        let showsName = named && !mine
        avatar.isHidden = !showsName
        avatar.frame = CGRect(x: 0, y: 22, width: 28, height: 28)
        name.isHidden = !showsName
        let top: CGFloat = showsName ? 22 : 0
        name.frame = CGRect(x: 36 + padX, y: 0, width: width - padX, height: 18)
        let box = CGSize(width: size.width + 2 * padX, height: max(2 * KitMetrics.bubbleRadius, size.height + 2 * padY))
        let x = mine ? width - box.width : 36
        bubble.frame = CGRect(origin: CGPoint(x: x, y: top), size: box)
        bubble.layer?.cornerRadius = min(KitMetrics.bubbleRadius, box.height / 2)
        bubble.layer?.backgroundColor = palette[mine ? .accent : .agent_bubble].cgColor
        body.frame = CGRect(x: x + padX, y: top + (box.height - size.height) / 2, width: size.width, height: size.height)
        return top + box.height
    }
}

extension GalleryView {
    /// Hosts the Live example over its card, and removes it for every other example.
    func alignConversation() {
        guard scene.story == .story09_chat,
              let card = scene.items.first(where: { $0.type == .card && $0.action == .step }) else {
            liveConversation?.removeFromSuperview()
            liveConversation = nil
            return
        }
        if liveConversation?.generation != scene.generation {
            liveConversation?.removeFromSuperview()
            let next = GalleryConversation(scene)
            addSubview(next)
            liveConversation = next
        }
        var frame = card.bounds.insetBy(dx: 1, dy: 1)
        frame.size.height += renderer.composer.topOffset
        liveConversation?.place(frame, in: scene)
    }
}
