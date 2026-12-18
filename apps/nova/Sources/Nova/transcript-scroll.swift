import AppKit
import HausKit
import NovaClient

/// Persist only the message identity and its signed offset, scoped to this window's account.
@MainActor struct TranscriptPosition {
    let id: String
    let offset: CGFloat

    init?(_ view: MessageText, rows: [MessageRow]) {
        let viewport = view.visibleRect
        guard let row = rows.first(where: { $0.message.id != nil && viewport.intersects($0.fullBounds) }),
              let id = row.message.id else { return nil }
        self.id = id
        offset = row.box.minY - viewport.minY
    }

    func top(in rows: [MessageRow]) -> CGFloat? {
        rows.first { $0.message.id == id }.map { $0.box.minY - offset }
    }
}

extension Transcript {
    var hasTypingLane: Bool { surface?.client.chatID != nil && surface?.client.selected?.isReadOnly != true }

    func fitComposer(_ available: CGRect) {
        let frame = engagement.place(under: available, enabled: hasTypingLane)
        guard scroll.frame != frame else { return }
        let follow = followsIncoming
        updating = true
        let top = scroll.contentView.bounds.minY
        scroll.frame = frame
        if follow { scroll.followEnd(animated: false) }
        else { scroll.restoreTop(top) }
        placeLatest()
        if let surface { turn.place(in: surface, lane: engagement.frame, above: engagement) }
        updating = false
    }

    var followingLatest: Bool { !browsingHistory && scroll.followsEnd }
    var followsIncoming: Bool {
        followingLatest && view.selectedRange().length == 0 && surface?.actions.modal != true
    }

    func textViewDidChangeSelection(_ notification: Notification) {
        guard !updating, !scroll.isHidden, let surface, let chat = surface.client.chatID else { return }
        if view.selectedRange().length > 0 { scroll.cancelFollow() }
        surface.client.followMessages(in: chat, atEnd: followsIncoming)
    }

    func placeLatest() {
        guard let surface, !scroll.isHidden, !rows.isEmpty, scroll.frame.height >= 44,
            surface.client.isBrowsingHistory || !followingLatest else {
            latest.show(false, animated: !scroll.isHidden && surface?.motionAllowed == true)
            return
        }
        let side = KitMetrics.smallButton
        latest.frame = CGRect(x: scroll.frame.midX-side/2, y: scroll.frame.maxY-16-side, width: side, height: side)
        latest.show(true, animated: surface.motionAllowed)
    }

    @objc func jumpToLatest() {
        guard let surface else { return }
        if surface.window?.firstResponder === latest { surface.window?.makeFirstResponder(view) }
        if view.selectedRange().length > 0 { view.setSelectedRange(NSRange(location: view.selectedRange().location, length: 0)) }
        if surface.client.isBrowsingHistory { surface.client.showLatestMessages() }
        else {
            scroll.followEnd(animated: surface.motionAllowed)
            placeLatest()
            surface.viewportChanged()
        }
    }

    func clipMoved() {
        guard !updating, !scroll.isHidden, let surface else { return }
        surface.viewportChanged()
        guard !scroll.isDriving else { return }
        placeLatest()
        if view.visibleRect.minY <= 160 {
            surface.client.loadEarlierMessages()
        } else if scroll.followsEnd {
            surface.client.loadLaterMessages()
        }
    }
}

@MainActor struct TranscriptSelection {
    private struct Mark {
        let message: TranscriptEntry
        let offset: Int

        init?(_ location: Int, rows: [MessageRow]) {
            guard let row = rows.last(where: { $0.range.location <= location }) else { return nil }
            message = row.message
            offset = location - row.range.location
        }

        func location(in rows: [MessageRow]) -> Int? {
            rows.first { $0.message.sameRow(as: message) }.map { $0.range.location + offset }
        }
    }

    private let start, end: Mark
    private let string: String

    init?(_ view: NSTextView, rows: [MessageRow]) {
        let selected = view.selectedRange()
        guard let text = view.textStorage?.mutableString,
            selected.location != NSNotFound, NSMaxRange(selected) <= text.length,
            let start = Mark(selected.location, rows: rows),
            let end = Mark(NSMaxRange(selected), rows: rows) else { return nil }
        self.start = start
        self.end = end
        string = text.substring(with: selected)
    }

    func restore(in view: NSTextView, rows: [MessageRow]) {
        guard let text = view.textStorage?.mutableString,
            let start = start.location(in: rows), let end = end.location(in: rows),
            start <= end, end <= text.length else { return }
        let range = NSRange(location: start, length: end - start)
        if text.substring(with: range) == string { view.setSelectedRange(range) }
    }
}

extension Surface {
    var isReadingWindow: Bool {
        commands.isHidden && !actions.modal && viewer.isHidden && NSApp.isActive && window?.isKeyWindow == true
            && window?.occlusionState.contains(.visible) == true
    }

    @objc func viewportChanged() {
        guard !transcript.updating, let chatID = client.chatID else { return }
        actions.reposition(in: self)
        client.followMessages(in: chatID, atEnd: transcript.followsIncoming)
        let reading = isReadingWindow
        let sequence = reading ? transcript.visibleSequence(in: chatID) : 0
        client.visible(chatID: chatID, sequence: sequence, focused: reading)
    }
}
