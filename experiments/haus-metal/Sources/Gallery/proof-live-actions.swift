import AppKit

extension Proof {
    func checkLiveActions(_ live: GalleryConversation) throws {
        guard let window = view.window, let last = live.rows.last,
            let row = live.views[last.id], let document = live.scroll.documentView
        else { throw GalleryError.failed("No message to exercise") }
        let bar = live.actions
        let crop = live.frame.insetBy(dx: -8, dy: -8)
        func center(_ child: NSView, in parent: NSView?) -> CGPoint {
            child.convert(CGPoint(x: child.bounds.midX, y: child.bounds.midY), to: parent)
        }
        func show(context: Bool) throws {
            let p = center(row.body, in: nil)
            guard view.hitTest(center(row.body, in: view.superview)) === row.body else {
                throw GalleryError.failed("Live message covered at \(p) in \(row.body.visibleRect)")
            }
            if context { row.body.rightMouseDown(with: try pointer(.rightMouseDown, at: p)) }
            else { row.body.mouseMoved(with: try pointer(.mouseMoved, at: p)) }
            guard bar.messageID == String(last.id), bar.modal == context else {
                throw GalleryError.failed("Wrong Live action target")
            }
        }
        func chooseAction(_ name: String) throws {
            guard let button = bar.buttons.first(where: { $0.title == name }),
                view.hitTest(center(button, in: view.superview)) === button,
                button.accessibilityLabel() == name else {
                throw GalleryError.failed("Unreachable Live action " + name)
            }
            button.performClick(nil)
        }
        try show(context: false)
        try save("live-hover", crop: crop)
        let face = bar.copyButton
        face.motionAllowed = { true }  // Step the hidden window's animation manually.
        let focus = window.firstResponder
        try chooseAction("Copy")
        guard let copy = bar.buttons.first(where: { $0.title == "Copy" }),
            view.clipboard.string(forType: .string) == last.text, !bar.isHidden,
            window.firstResponder === focus, face.frame == copy.frame, face.copied, face.animating
        else { throw GalleryError.failed("Copy lost the toolbar or failed to confirm in place") }
        let buttonStrip = bar.convert(copy.frame, to: view).insetBy(dx: -145, dy: -55)
        func sample(_ phase: String) throws {
            for frame in 0...9 {
                if frame > 0 { face.advance(by: 1.0 / 30) }
                try save("live-copy-\(phase)-\(frame)", crop: buttonStrip)
            }
        }
        try sample("enter")
        guard face.progress == 1, !face.animating else { throw GalleryError.failed("Unsettled check") }
        try save("live-copied", crop: crop)
        try chooseAction("Copy")
        guard !face.animating, waitFor({ copy.toolTip == "Copy" }, timeout: 3),
            copy.superview === bar, !face.copied else { throw GalleryError.failed("Copy reset or repeat") }
        try sample("exit")
        guard face.progress == 0 else { throw GalleryError.failed("Unsettled Copy") }
        try chooseAction("Copy")
        live.scroll.restoreTop(live.scroll.contentView.bounds.minY - 32)
        guard bar.isHidden else { throw GalleryError.failed("Hover survived scrolling") }
        live.scroll.followEnd(.instant)

        view.reviewStamps = true
        defer { view.reviewStamps = false }
        try show(context: false)
        guard !face.copied, face.progress == 0 else {
            throw GalleryError.failed("Stale copy confirmation after scrolling")
        }
        try chooseAction("React with 👍")
        live.advanceStickers(by: 1.25)
        try show(context: true)
        try save("live-context")
        try chooseAction("Add reaction")
        let responder = window.firstResponder
        let offset = row.frame.minY - document.visibleRect.minY
        live.receive()
        guard bar.mode == .picker, bar.buttons.count == 48, bar.ownsFocus,
            bar.messageID == String(last.id), window.firstResponder === responder,
            abs(row.frame.minY - document.visibleRect.minY - offset) < 1,
            (view.accessibilityChildren() as? [NSView])?.first === bar
        else { throw GalleryError.failed("Live arrival moved the reaction picker") }
        try save("live-picker")
        try chooseAction("Heart")
        live.advanceStickers(by: 0.065)
        guard let pile = row.pile, pile.stickers.count == 2, let face = pile.stickers.last?.face, face.stamping,
            pile.subviews.compactMap({ $0 as? KitSticker }).last === face,
            document.subviews.last === pile else {
            throw GalleryError.failed("Live stamp behind another reaction")
        }
        try save("live-stamp", crop: crop)
        live.advanceStickers(by: 1.25)
        try save("live-reactions", crop: crop)
        pile.stickers[0].performClick(nil)
        guard row.reactions == ["❤️"] else { throw GalleryError.failed("Live sticker removal") }

        window.makeFirstResponder(row.body)
        try key("@context")
        try chooseAction("Add reaction")
        try key("@down")
        guard (window.firstResponder as? NSButton)?.tag == 6 else { throw GalleryError.failed("Picker navigation") }
        try key("@escape")
        guard bar.mode == .context else { throw GalleryError.failed("Picker Escape") }
        try key("@escape")
        guard bar.isHidden, window.firstResponder === row.body else { throw GalleryError.failed("Live focus return") }
        try show(context: true)
        try chooseAction("Reply")
        guard live.pendingReply == last.id, window.firstResponder === view.field.editor else {
            throw GalleryError.failed("Live reply focus")
        }
        try insert("I'll take a look.", editor: view.field.editor)
        try save("live-reply")
        try key("@enter")
        guard live.rows.last?.replyID == last.id, live.pendingReply == nil,
            scene.state.reply == 0, live.scroll.followsEnd else { throw GalleryError.failed("Live lost the quoted parent") }
        try save("live-quoted", crop: crop)
        guard let sent = live.rows.last, let quote = live.views[sent.id]?.quote,
            view.hitTest(center(quote, in: view.superview)) === quote else { throw GalleryError.failed("Quote hit target") }
        quote.performClick(nil)
        guard window.firstResponder === row.body, !row.body.visibleRect.isEmpty else {
            throw GalleryError.failed("Quote did not reveal its parent")
        }
        try checkLiveLink(live)
        try press("Change theme")
        guard let light = view.liveConversation, let link = light.rows.first(where: { $0.text.contains("https://") }),
            let body = light.views[link.id]?.body else { throw GalleryError.failed("Missing light Live link") }
        light.reveal(link.id)
        body.mouseMoved(with: try pointer(.mouseMoved, at: center(body, in: nil)))
        guard let button = light.actions.buttons.first(where: { $0.title == "Copy" }) else {
            throw GalleryError.failed("Missing Copy on linked message")
        }
        view.applyMotionPreference(true)
        button.performClick(nil)
        guard light.actions.copyButton.progress == 1, !light.actions.copyButton.animating else {
            throw GalleryError.failed("Reduce Motion should show the check immediately")
        }
        try save("live-copied-light", crop: light.frame)
        view.applyMotionPreference(false) // reviewLiveConversation restores the original preference on exit.
        try press("Change theme")
        try open("Buttons", "Copy")
        try press("Copy")
        guard view.copyButton.copied, view.clipboard.string(forType: .string) == "https://haus.chat" else {
            throw GalleryError.failed("Standalone Copy")
        }
        try save("button-copied")
        try press("Enabled")
        guard view.copyButton.superview == nil, !scene.controls.contains(where: { $0.action == .copy }) else {
            throw GalleryError.failed("Disabled Copy still active")
        }
        try save("button-copy-disabled")
        print("Live hover, menu, incoming during picker, stamp, removal, keyboard and reply passed")
    }

    private func checkLiveLink(_ live: GalleryConversation) throws {
        guard let row = live.rows.first(where: { $0.text.contains("https://") }), let body = live.views[row.id]?.body,
            let window = view.window else { throw GalleryError.failed("Missing Live link") }
        live.reveal(row.id)
        let label = (body.string as NSString).range(of: "View the pull request")
        guard label.location != NSNotFound else { throw GalleryError.failed("Unrendered link") }
        body.setSelectedRange(label)
        body.copy(nil)
        guard view.clipboard.string(forType: .string) == "View the pull request" else {
            throw GalleryError.failed("Live selection copy")
        }
        body.setSelectedRange(NSRange(location: label.location, length: 0))
        guard body.accessibilityPerformShowMenu(),
            let copy = live.actions.buttons.first(where: { $0.title == "Copy link" }) else {
            throw GalleryError.failed("Missing link command")
        }
        copy.performClick(nil)
        guard view.clipboard.string(forType: .string) == "https://github.com/zknicker/haus/pulls",
            window.firstResponder === body, live.actions.isHidden, live.actions.copyNotice?.superview === live
        else { throw GalleryError.failed("Copy link destination, confirmation or focus") }
        try save("live-link-copied", crop: live.frame)
        try key("@tab")
        try insert("Still drafting", editor: view.field.editor)
        try key("@back")
        guard let focused = window.firstResponder as? ConversationBody else {
            throw GalleryError.failed("Shift-Tab skipped Live transcript")
        }
        try key("@up")
        guard let previous = window.firstResponder as? ConversationBody, previous !== focused,
            previous.accessibilityPerformShowMenu(), let reply = live.actions.buttons.first(where: { $0.title == "Reply" })
        else { throw GalleryError.failed("Cannot navigate Live messages by keyboard") }
        reply.performClick(nil)
        try key("@escape")
        guard live.pendingReply == nil, scene.draft == "Still drafting", window.firstResponder === view.field.editor
        else { throw GalleryError.failed("Cancel reply lost draft or focus") }
    }
}
