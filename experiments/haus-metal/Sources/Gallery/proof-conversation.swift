import AppKit

extension Proof {
    /// Drives the AI chat Live example: follow, hold the reader's place, prepend, send and jump.
    func reviewLiveConversation() throws {
        try open("AI chat", "Live")
        guard let live = view.liveConversation, live.rows == ConversationFixture.recent else {
            throw GalleryError.failed("Live chat did not host its fixture")
        }
        let header = try find("Receive").bounds.union(find("Load earlier").bounds)
        let crop = live.frame.union(header).insetBy(dx: -12, dy: -12)
        guard live.scroll.followsEnd, distanceFromEnd(live) < 1 else {
            throw GalleryError.failed("Live chat did not open at the latest message")
        }
        try checkSelectableText(live)
        try save("live-chat", crop: crop)
        try exerciseFollow(live, crop: crop)

        try press("Receive")
        guard live.rows.count == ConversationFixture.recent.count + 1,
            live.scroll.followsEnd
        else { throw GalleryError.failed("Receiving at the end stopped following") }

        live.scroll.restoreTop(0)
        guard !live.scroll.followsEnd else { throw GalleryError.failed("Reading earlier rows still follows") }
        try press("Receive")
        guard live.scroll.contentView.bounds.minY < 1, !live.scroll.followsEnd else {
            throw GalleryError.failed("A received reply moved the reader")
        }
        try save("live-chat-reading", crop: crop)

        let anchor = try rowView(live, live.rows[0].id)
        let offset = anchor.frame.minY - live.scroll.contentView.bounds.minY
        try press("Load earlier")
        guard live.rows.count == ConversationFixture.recent.count + 2 + ConversationFixture.pageSize,
            abs(anchor.frame.minY - live.scroll.contentView.bounds.minY - offset) < 1
        else { throw GalleryError.failed("Loading earlier rows moved the reader") }

        live.latest.performClick(nil)
        guard live.scroll.followsEnd else {
            throw GalleryError.failed("Jump to latest did not follow the end")
        }

        live.scroll.restoreTop(0)
        scene.edit("Ship the live chat")
        scene.send(.submit)
        guard live.rows.last == ConversationRow(id: live.rows.last?.id ?? 0, author: nil, text: "Ship the live chat"),
            live.scroll.followsEnd
        else { throw GalleryError.failed("Sending did not show the message at the end") }

        let children = view.accessibilityChildren() ?? []
        guard children.contains(where: { ($0 as AnyObject) === live }),
            live.accessibilityRole() == .group
        else { throw GalleryError.failed("Live chat is missing from accessibility") }
        try save("live-chat-sent", crop: crop)
        print("Live chat follow, reading hold, prepend, jump and send passed")
    }

    private func exerciseFollow(_ live: GalleryConversation, crop: CGRect) throws {
        let scroll = live.scroll
        let end = scroll.contentView.bounds.minY
        scroll.restoreTop(end - 180)
        scroll.beginFollow(at: 0)
        var top = scroll.contentView.bounds.minY
        for ms in [30, 75, 180] {
            scroll.advanceFollow(to: Double(ms) / 1000)
            let next = scroll.contentView.bounds.minY
            guard next > top, next <= end, scroll.followsEnd else {
                throw GalleryError.failed("Jump reversed or overshot at \(ms) ms")
            }
            try save("live-jump-\(ms)", crop: crop)
            top = next
        }
        guard !scroll.isFollowing, distanceFromEnd(live) < 1 else {
            throw GalleryError.failed("Jump did not settle")
        }
        scroll.restoreTop(end - 180)
        scroll.beginFollow(at: 0)
        scroll.advanceFollow(to: 0.045)
        guard let event = CGEvent(scrollWheelEvent2Source: nil, units: .pixel,
            wheelCount: 1, wheel1: 40, wheel2: 0, wheel3: 0), let wheel = NSEvent(cgEvent: event)
        else { throw GalleryError.failed("Wheel event") }
        let before = scroll.contentView.bounds.minY
        scroll.scrollWheel(with: wheel)
        let interrupted = scroll.contentView.bounds.minY
        scroll.advanceFollow(to: 0.18)
        guard !scroll.isFollowing, interrupted == scroll.contentView.bounds.minY else {
            throw GalleryError.failed("Jump fought the wheel")
        }
        guard waitFor({ scroll.contentView.bounds.minY < before && !live.latest.isHidden }) else {
            throw GalleryError.failed("Wheel did not reclaim the transcript at \(before), now \(scroll.contentView.bounds.minY)")
        }
        live.latest.performClick(nil)
    }

    private func distanceFromEnd(_ live: GalleryConversation) -> CGFloat {
        abs((live.scroll.documentView?.frame.height ?? 0) - live.scroll.contentView.bounds.maxY)
    }

    private func rowView(_ live: GalleryConversation, _ id: Int) throws -> ConversationRowView {
        let rows = live.scroll.documentView?.subviews.compactMap { $0 as? ConversationRowView } ?? []
        guard let row = rows.first(where: { $0.row.id == id }) else {
            throw GalleryError.failed("Missing live row \(id)")
        }
        return row
    }

    private func checkSelectableText(_ live: GalleryConversation) throws {
        guard let last = live.rows.last else { throw GalleryError.failed("Empty live chat") }
        let row = try rowView(live, last.id)
        let point = row.body.convert(CGPoint(x: row.body.bounds.midX, y: row.body.bounds.midY), to: view)
        let hit = view.hitTest(view.convert(point, to: view.superview))
        guard hit === row.body || hit?.isDescendant(of: row.body) == true,
            row.body.isSelectable, !row.body.isEditable
        else { throw GalleryError.failed("Live message text is not selectable under the pointer") }
    }
}
