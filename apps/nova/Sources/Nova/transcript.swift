import AppKit
import HausKit
import HausModels

@MainActor final class Transcript: NSObject, NSTextViewDelegate {
    var openLink: (URL) -> Void = { _ in }
    let scroll = NSScrollView()
    let view = MessageText(frame: .zero)
    let engagement = EngagementStrip()
    let latest = LatestMessageButton()
    let turn = TurnButton()
    let motion = TranscriptScrollMotion()
    weak var surface: Surface?
    private var displayed: [TranscriptEntry] = []
    private var prepared: [MessageBody.Prepared] = []
    private var viewer: String?
    private var chatID: String?
    private var serverID: String?
    private var projectLinks: TranscriptProjectLinks?
    private var captainLinks: TranscriptCaptainLinks?
    private var light: Int32?
    private var highContrast = false
    private var textScale: CGFloat = 0
    private var width: CGFloat = 0
    private var browsingHistory = false
    private(set) var rows: [MessageRow] = []
    var ranges: [(NSRange, ChatMessage)] {
        rows.compactMap { row in row.message.posted.map { (row.range, $0) } }
    }
    var focusedReply: String?
    let media = TranscriptMedia()
    let blocks = TranscriptBlocks()
    var manualStamps = false
    var movingStickers: [KitSticker] = []
    var rowDecorations: [MessageDecorations] = []
    var updating = false

    override init() {
        super.init()
        view.transcript = self
        view.delegate = self
        scroll.drawsBackground = false
        scroll.borderType = .noBorder
        scroll.hasVerticalScroller = true
        scroll.scrollerStyle = .overlay
        scroll.autohidesScrollers = true
        view.isEditable = false
        view.isSelectable = true
        view.focusRingType = .none
        view.linkTextAttributes = [.cursor: NSCursor.pointingHand]
        view.drawsBackground = false
        view.isVerticallyResizable = true
        view.autoresizingMask = [.width]
        view.textContainerInset = CGSize(width: 8, height: 18)
        view.textContainer?.lineFragmentPadding = 0
        view.textContainer?.widthTracksTextView = true
        view.setAccessibilityLabel("Messages")
        scroll.documentView = view
        scroll.contentView.postsBoundsChangedNotifications = true
        NotificationCenter.default.addObserver(
            self, selector: #selector(clipMoved), name: NSView.boundsDidChangeNotification,
            object: scroll.contentView)
    }

    func textView(_ textView: NSTextView, clickedOnLink link: Any, at charIndex: Int) -> Bool {
        guard let url = link as? URL else { return true }
        if url.isWebLink {
            openLink(url)
        } else if let surface, !view.isHiddenOrHasHiddenAncestor,
            let row = rows.first(where: { NSLocationInRange(charIndex, $0.range) }),
            row.message.posted?.chatID == surface.client.chatID,
            textView.messageLink(at: charIndex, in: row.range) == url,
            viewer == surface.client.viewerID {
            let message = row.message.posted
            if let id = TranscriptProjectLinks(surface.client).projectID(for: url, in: message) {
                surface.navigate(.go(.chat(id)))
            } else if let agent = TranscriptCaptainLinks(surface.client).agentID(for: url, in: message) {
                surface.showCaptainProfile(agentID: agent)
            }
        }
        return true
    }

    func visibleSequence(in id: String) -> Int {
        guard !view.isHiddenOrHasHiddenAncestor else { return 0 }
        return rows.last {
            $0.message.posted?.chatID == id && view.visibleRect.intersects($0.fullBounds)
        }?.message.posted?.sequence ?? 0
    }

    func show(in surface: Surface, frame available: CGRect?) {
        self.surface = surface
        let client = surface.client
        if engagement.superview == nil {
            surface.addSubview(engagement, positioned: .above, relativeTo: scroll)
            surface.addSubview(latest, positioned: .above, relativeTo: engagement)
            latest.target = self
            latest.action = #selector(jumpToLatest)
        }
        let frame = available.map { engagement.place(under: $0, enabled: hasTypingLane) }
        if frame == nil { engagement.frame = .zero }
        let switched = chatID != client.chatID || serverID != client.server?.id || viewer != client.viewerID
        if switched {
            chatID = client.chatID
            serverID = client.server?.id
        }
        let canonical = client.messages ?? []
        let pending = switched ? [] : displayed.filter { $0.posted == nil }
        let (outgoing, submitted) = reconcile(pending, with: canonical, in: client)
        let branches = client.taskBranches
        let questions = Dictionary(canonical.compactMap { message in
            message.body?.decision.map { (message.id, $0.question) }
        }, uniquingKeysWith: { first, _ in first })
        let messages = frame == nil ? [] : canonical.map {
            TranscriptEntry(client.displayingReactions($0), tasks: branches[$0.id] ?? [], questions: questions)
        } + outgoing
        let oldTop = view.visibleRect.minY
        let first = rows.first { view.visibleRect.intersects($0.fullBounds) }
        let prepended = displayed.first.map { previous in
            messages.first?.sameRow(as: previous) == false &&
                messages.contains { $0.sameRow(as: previous) }
        } ?? false
        let follow = switched || submitted || (!prepended && followsIncoming)
        // The bottom of the previous page is not the end of the conversation.
        browsingHistory = client.isBrowsingHistory
        let resized = frame != scroll.frame
        let wasEmpty = displayed.isEmpty
        updating = true
        defer { updating = false }
        scroll.isHidden = frame == nil
        if let frame { scroll.frame = frame }
        let size = scroll.contentSize
        let projectLinks = TranscriptProjectLinks(client)
        let captainLinks = TranscriptCaptainLinks(client)
        let contrast = surface.scene.highContrast
        let contentChanged = switched || displayed != messages || light != surface.scene.light ||
            highContrast != contrast || textScale != surface.scene.textScale
            || self.projectLinks != projectLinks || self.captainLinks != captainLinks
        let rebuild = blocks.takeDirty() || contentChanged || width != size.width
        if rebuild {
            motion.cancel()
            let focused = view.window?.firstResponder as? NSButton
            let key = !switched && focused?.isDescendant(of: view) == true ? focused?.identifier : nil
            let reaction = (focused?.superview as? ReactionPile)?.messageID
            let selection = switched ? nil : TranscriptSelection(view, rows: rows)
            displayed = messages
            self.projectLinks = projectLinks
            self.captainLinks = captainLinks
            viewer = client.viewerID
            light = surface.scene.light
            highContrast = contrast
            textScale = surface.scene.textScale
            width = size.width
            if switched {
                surface.actions.close()
                media.reset()
            }
            view.minSize = size
            view.setFrameSize(size)
            let style = MessageBody(palette: Palette(surface.scene), width: width - 16, viewer: viewer,
                                    projectLinks: projectLinks, captainLinks: captainLinks, blockHeight: blocks.height)
            if contentChanged { prepared = messages.map(style.prepare) }
            let (text, next) = style.layout(prepared)
            view.textStorage?.setAttributedString(text)
            rows = next
            view.sizeToFit()
            layoutRows()
            if contentChanged || !placeDecorations() { decorate(in: surface, switched: switched) }
            if let key {
                if let button = control(key) {
                    if button === focused, let attachment = button as? AttachmentButton {
                        attachment.reveal()
                    } else if button !== focused {
                        view.window?.makeFirstResponder(button)
                    }
                } else if let reaction, let previous = focused as? ReactionButton {
                    let pile = reactionPile(reaction)
                    let peer = pile?.stickers.first { $0.emoji == previous.emoji }
                    let sibling: NSView? = peer ?? pile?.stickers.first
                    view.window?.makeFirstResponder(sibling ?? view)
                }
            }
            selection?.restore(in: view, rows: rows)
            if !follow, let first, let anchor = rows.first(where: { $0.message.sameRow(as: first.message) }) {
                view.scroll(CGPoint(x: 0, y: max(0, oldTop + anchor.box.minY - first.box.minY)))
            } else if !switched {
                view.scroll(CGPoint(x: 0, y: oldTop))
            }
        }
        if focusedReply != client.draft.replyTarget?.id {
            focusedReply = client.draft.replyTarget?.id
            view.needsDisplay = true
        }
        if let id = client.takeMessageJump(), let row = rows.first(where: { $0.message.id == id }) {
            motion.cancel()
            let y = max(0, row.box.midY - view.visibleRect.height / 2)
            view.scroll(CGPoint(x: 0, y: y))
            view.flash(row)
            if y <= 160 { client.loadEarlierMessages() }
        } else if follow && frame != nil && (rebuild || resized) {
            if switched || submitted || wasEmpty {
                view.scrollToEndOfDocument(nil)
            } else {
                motion.followEnd(of: view)
            }
        }
        engagement.show(in: surface, media: media, reset: switched)
        turn.place(in: surface, lane: engagement.frame, above: engagement)
        latest.apply(Palette(surface.scene))
        placeLatest()
    }

    private var hasTypingLane: Bool { surface?.client.chatID != nil && surface?.client.selected?.isReadOnly != true }

    func fitComposer(_ available: CGRect) {
        let frame = engagement.place(under: available, enabled: hasTypingLane)
        guard scroll.frame != frame else { return }
        let follow = followsIncoming
        motion.cancel()
        updating = true
        scroll.frame = frame
        placeLatest()
        if let surface { turn.place(in: surface, lane: engagement.frame, above: engagement) }
        if follow { view.scrollToEndOfDocument(nil) }
        updating = false
    }

    private var followingLatest: Bool { !browsingHistory && (motion.isFollowing || isAtEnd) }
    var followsIncoming: Bool { followingLatest && surface?.actions.modal != true }

    func placeLatest() {
        guard let surface, !scroll.isHidden, !rows.isEmpty, scroll.frame.height >= 44,
            surface.client.isBrowsingHistory || !followingLatest else {
            latest.isHidden = true
            return
        }
        let side = KitMetrics.smallButton
        latest.frame = CGRect(x: scroll.frame.midX-side/2, y: scroll.frame.maxY-16-side, width: side, height: side)
        latest.isHidden = false
    }

    @objc private func jumpToLatest() {
        guard let surface else { return }
        if surface.window?.firstResponder === latest { surface.window?.makeFirstResponder(view) }
        if surface.client.isBrowsingHistory { surface.client.showLatestMessages() }
        else {
            motion.followEnd(of: view)
            placeLatest()
            surface.viewportChanged()
        }
    }

    private var isAtEnd: Bool {
        view.visibleRect.maxY >= view.bounds.maxY - view.textContainerInset.height
    }

    @objc private func clipMoved() {
        guard !updating, !motion.driving, !scroll.isHidden, let client = surface?.client else { return }
        motion.cancel()
        placeLatest()
        if view.visibleRect.minY <= 160 {
            client.loadEarlierMessages()
        } else if isAtEnd {
            client.loadLaterMessages()
        }
    }

    private func layoutRows() {
        guard let layout = view.layoutManager, let container = view.textContainer else { return }
        layout.ensureLayout(for: container)
        let origin = view.textContainerOrigin
        for i in rows.indices {
            let glyphs = layout.glyphRange(forCharacterRange: rows[i].range, actualCharacterRange: nil)
            // A multiline glyph bounding box includes the whole container. Only the used
            // line fragments define the bubble and the attachment strip's trailing edge.
            var rect = CGRect.null
            layout.enumerateLineFragments(forGlyphRange: glyphs) { _, used, _, _, _ in
                rect = rect.union(used)
            }
            guard !rect.isNull else { continue }
            rect = rect.offsetBy(dx: origin.x, dy: origin.y)
            rect = rect.insetBy(dx: -KitMetrics.bubbleX, dy: -KitMetrics.bubbleY)
            if rows[i].end { rect.size.width = view.bounds.width - origin.x - rect.minX }
            if !rows[i].body { rect.size.height = 4 }
            let code = codePanels(in: rows[i].range, bubble: &rect)
            blocks.widen(rows[i].range, bubble: &rect, in: self)
            rows[i].box = rect
            rows[i].code = code
        }
        blocks.place(in: self)
        view.needsDisplay = true
    }

    func row(at point: CGPoint) -> MessageRow? {
        rows.last { $0.message.posted != nil && $0.fullBounds.insetBy(dx: -5, dy: -3).contains(point) }
    }
}
