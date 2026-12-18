import AppKit
import HausKit
import HausModels

extension Parity {
    enum ChatStep: String {
        case project, dm, search, realtime, references, profile
        case tasks, decisions, activity, issues, turn, claims
        case appearance, reminders, usage, skills, triggers, notifications
        case drive, revisions, sharing, browser, pages
        case composer, history, engagements, composerRecovery = "composer-recovery"
        case reactions, reactionRestore = "reaction-restore", reactionRemoved = "reaction-removed"
        case replySend = "reply-send", replyRestore = "reply-restore"
        case attachmentsSend = "attachments-send", attachmentsRestore = "attachments-restore"
    }

    static func chat(_ step: ChatStep, _ surface: Surface, output: URL) async throws {
        let data = try Data(contentsOf: output.appendingPathComponent(step.rawValue + "-input.json"))
        let report: any Encodable
        switch step {
        case .project: report = try await project(surface, data, output: output)
        case .dm: report = try await dm(surface, data, output: output)
        case .search: report = try await search(surface, data, output: output)
        case .realtime: report = try await realtime(surface, data, output: output)
        case .references: report = try await references(surface, data, output: output)
        case .profile: report = try await profile(surface, data, output: output)
        case .tasks: report = try await tasks(surface, data, output: output)
        case .decisions: report = try await decisions(surface, data, output: output)
        case .activity: report = try await activity(surface, data, output: output)
        case .issues: report = try await issues(surface, data, output: output)
        case .turn: report = try await turn(surface, data, output: output)
        case .claims: report = try await claims(surface, data, output: output)
        case .appearance: report = try await appearance(surface, data, output: output)
        case .reminders: report = try await reminders(surface, data, output: output)
        case .usage: report = try await usage(surface, data, output: output)
        case .skills: report = try await skills(surface, data, output: output)
        case .triggers: report = try await triggers(surface, data, output: output)
        case .notifications: report = try await notifications(surface, data, output: output)
        case .drive: report = try await drive(surface, data, output: output)
        case .revisions: report = try await revisions(surface, data, output: output)
        case .sharing: report = try await sharing(surface, data, output: output)
        case .browser: report = try await browser(surface, data, output: output)
        case .pages: report = try await pages(surface, data, output: output)
        case .composerRecovery: report = try await composerRecovery(surface, data, output: output)
        case .composer: report = try await composer(surface, data, output: output)
        case .history: report = try await history(surface, data, output: output)
        case .engagements: report = try await verifyEngagements(surface, data, output: output)
        case .reactions, .reactionRestore, .reactionRemoved:
            report = try await reactions(surface, data, output: output, step: step)
        case .replySend, .replyRestore:
            report = try await replies(surface, data, output: output, restoring: step == .replyRestore)
        case .attachmentsSend, .attachmentsRestore:
            report = try await attachments(surface, data, output: output, restoring: step == .attachmentsRestore)
        }
        try JSONEncoder().encode(report).write(to: output.appendingPathComponent(step.rawValue + ".json"))
    }

    static func hit(_ button: NSButton, in surface: Surface) throws {
        let point = CGPoint(x: button.bounds.midX, y: button.bounds.midY)
        guard button.isEnabled, !button.isHiddenOrHasHiddenAncestor,
            button.visibleRect.contains(point), surface.hitTest(button.convert(point, to: surface.superview)) === button
        else { throw Failure(reason: "Unreachable \(button.accessibilityLabel() ?? button.title)") }
        button.performClick(nil)
    }

    static func chatKey(_ view: NSView, _ code: UInt16, flags: NSEvent.ModifierFlags = []) throws {
        guard let window = view.window, window.firstResponder === view,
            let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: flags,
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, characters: code == 36 ? "\r" : "", charactersIgnoringModifiers: "", isARepeat: false, keyCode: code)
        else { throw Failure(reason: "Missing keyboard target for \(code)") }
        view.keyDown(with: event)
    }

    static func reveal(_ id: String, content: String, in surface: Surface) throws -> MessageRow {
        let transcript = surface.transcript
        guard let row = transcript.rows.first(where: { $0.message.id == id }) else {
            throw Failure(reason: "Message missing from the page")
        }
        let view = transcript.view
        view.scroll(CGPoint(x: 0, y: max(0, row.box.midY - view.visibleRect.height / 2)))
        guard visible(in: surface, matching: [content]).map(\.id) == [id] else {
            throw Failure(reason: "Expected one visible copy of \(content)")
        }
        return row
    }

    static func messageAction(_ name: String, in surface: Surface) throws {
        guard let button = surface.actions.buttons.first(where: { $0.title == name }) else {
            throw Failure(reason: "No \(name) button in message actions")
        }
        try hit(button, in: surface)
    }

    static func expose(_ row: MessageRow, in surface: Surface, context: Bool) throws {
        let view = surface.transcript.view
        let point = CGPoint(x: row.box.midX, y: row.box.midY)
        guard surface.hitTest(view.convert(point, to: surface.superview)) === view,
            let event = NSEvent.mouseEvent(with: context ? .rightMouseDown : .mouseMoved, location: view.convert(point, to: nil),
                modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime,
                windowNumber: surface.window!.windowNumber, context: nil, eventNumber: 0, clickCount: 1, pressure: 1)
        else { throw Failure(reason: "The message is covered") }
        if context { view.rightMouseDown(with: event) }
        else { view.mouseMoved(with: event) }
        guard surface.actions.messageID == row.message.id, surface.actions.modal == context else {
            throw Failure(reason: "Wrong message action target")
        }
    }

    private struct React: Decodable {
        let content, emoji, messageID, peerID, viewerID: String
    }
    private struct Reactions: Encodable {
        struct Group: Codable, Equatable {
            let emoji: String
            var actorIDs: [String]
        }
        struct Sticker: Encodable {
            let label: String
            let checked: Bool
        }
        let messageID: String
        let stickers: [Sticker]
        var reactions: [Group]?
        var before: [Group]?
        var after: [Group]?
        var beforeStickers: [Sticker]?
        var focusRestored: Bool?
        var keyboardPicker: Bool?
    }

    private static func reactions(_ surface: Surface, _ data: Data, output: URL, step: ChatStep) async throws -> Reactions {
        let restoring = step == .reactionRestore
        let request = try JSONDecoder().decode(React.self, from: data)
        let id = request.messageID
        let row = try reveal(id, content: request.content, in: surface)
        func stickers() -> [ReactionButton] {
            let pile = surface.transcript.reactionPile(id)
            return pile?.stickers.filter { !$0.isHiddenOrHasHiddenAncestor && !$0.visibleRect.isEmpty } ?? []
        }
        func observed() -> [Reactions.Group] {
            var list: [Reactions.Group] = []
            for button in stickers() {
                if list.last?.emoji == button.emoji {
                    list[list.count-1].actorIDs.append(button.actorID)
                } else { list.append(.init(emoji: button.emoji, actorIDs: [button.actorID])) }
            }
            return list
        }
        func observedStickers() throws -> [Reactions.Sticker] {
            var identifiers: Set<NSUserInterfaceItemIdentifier> = []
            return try stickers().map { button in
                guard let id = button.identifier, !id.rawValue.isEmpty, identifiers.insert(id).inserted,
                    button.accessibilityRole() == .checkBox, let label = button.accessibilityLabel(),
                    let checked = button.accessibilityValue() as? Int, checked == 0 || checked == 1
                else { throw Failure(reason: "Sticker lacks a distinct identity, label or checked state") }
                return .init(label: label, checked: checked == 1)
            }
        }
        guard surface.transcript.movingStickers.isEmpty else { throw Failure(reason: "Replayed saved reactions") }
        surface.transcript.manualStamps = true
        defer { surface.transcript.manualStamps = false }
        let before = observed()
        let beforeStickers = try observedStickers()
        let owner = request.viewerID
        guard surface.client.viewerID == owner, before.first?.actorIDs.first == request.peerID,
            before.first?.actorIDs.contains(owner) == restoring
        else { throw Failure(reason: "Initial reaction actors") }
        if step == .reactionRemoved {
            try capture(surface, to: output.appendingPathComponent("nova.png"))
            return .init(messageID: id, stickers: beforeStickers, reactions: before)
        }
        if restoring {
            guard let peer = stickers().last(where: { $0.actorID == request.peerID }),
                let key = peer.identifier, let window = surface.window,
                window.makeFirstResponder(peer), window.firstResponder === peer
            else { throw Failure(reason: "Could not focus the peer sticker") }
            let size = surface.frame.size
            let initialWidth = surface.transcript.scroll.frame.width
            surface.setFrameSize(.init(width: size.width - 32, height: size.height))
            surface.refresh()
            guard surface.transcript.scroll.frame.width < initialWidth,
                let narrow = surface.transcript.rows.first(where: { $0.message.id == id }),
                let pile = peer.superview,
                abs(narrow.end ? pile.frame.maxX - narrow.box.maxX : pile.frame.minX - narrow.box.minX) <= 1,
                stickers().first(where: { $0.identifier == key }) === peer, window.firstResponder === peer
            else { throw Failure(reason: "Resize moved the sticker away from its message or lost keyboard focus") }
            guard let sticker = stickers().first(where: { $0.emoji == request.emoji && $0.actorID == owner }),
                window.makeFirstResponder(sticker), window.firstResponder === sticker else {
                throw Failure(reason: "Missing viewer sticker on reload")
            }
            try hit(sticker, in: surface)
            surface.setFrameSize(size)
            surface.refresh()
        } else {
            try verifyReactionPicker(row, in: surface, output: output)
            surface.refresh()
            guard let face = stickers().first(where: { $0.actorID == owner })?.face,
                surface.transcript.movingStickers.filter(\.stamping) == [face], surface.client.reactionPending(messageID: id, emoji: request.emoji)
            else { throw Failure(reason: "Picker did not stamp only the new actor before the receipt") }
            surface.transcript.advanceStickers(by: 0.065)
            try capture(surface, to: output.appendingPathComponent("nova-stamp.png"))
            surface.transcript.advanceStickers(by: 0.29)
            try capture(surface, to: output.appendingPathComponent("nova-impact.png"))
            surface.transcript.advanceStickers(by: 1)
        }
        try await wait("Observe the changed reaction pile") {
            !surface.client.reactionPending(messageID: id, emoji: request.emoji) && observed() != before
        }
        if !restoring && !surface.transcript.movingStickers.isEmpty {
            throw Failure(reason: "Server receipt replayed the reaction")
        }
        guard surface.actions.isHidden else { throw Failure(reason: "Reaction menu stayed open") }
        try capture(surface, to: output.appendingPathComponent(restoring ? "nova-removed.png" : "nova-reactions.png"))
        let visibleStickers = try observedStickers()
        if restoring {
            guard let remaining = stickers().first(where: { $0.emoji == request.emoji && $0.actorID == request.peerID }),
                surface.window?.firstResponder === remaining
            else { throw Failure(reason: "Removing a focused sticker must return to its surviving peer") }
            return .init(messageID: id, stickers: visibleStickers, before: before, after: observed(),
                beforeStickers: beforeStickers, focusRestored: true)
        }
        return .init(messageID: id, stickers: visibleStickers, reactions: observed(),
            beforeStickers: beforeStickers, keyboardPicker: true)
    }

    private static func verifyReactionPicker(_ row: MessageRow, in surface: Surface, output: URL) throws {
        let actions = surface.actions
        let view = surface.transcript.view
        guard let window = surface.window, window.makeFirstResponder(view) else {
            throw Failure(reason: "Could not focus transcript before opening the reaction picker")
        }
        try expose(row, in: surface, context: true)
        try messageAction("Add reaction", in: surface)
        guard actions.mode == .picker, actions.buttons.count == 48,
            let first = window.firstResponder as? MessageActionButton, first.tag == 0 else {
            throw Failure(reason: "Incomplete reaction grid or missing initial focus")
        }
        try chatKey(first, 125)
        guard let next = window.firstResponder as? MessageActionButton, next.tag == 6, next.showsRing else {
            throw Failure(reason: "ArrowDown did not focus the next picker row")
        }
        try chatKey(next, 53)
        guard actions.mode == .context, let trigger = window.firstResponder as? MessageActionButton,
            trigger.title == "Add reaction", trigger.showsRing else {
            throw Failure(reason: "Escape lost the reaction trigger")
        }
        try chatKey(trigger, 53)
        guard actions.isHidden, window.firstResponder === view else {
            throw Failure(reason: "Closing the context menu did not restore transcript focus")
        }
        try expose(row, in: surface, context: true)
        let outside = CGPoint(x: 4, y: 4)
        guard surface.hitTest(surface.convert(outside, to: surface.superview)) === actions,
            let click = NSEvent.mouseEvent(with: .leftMouseDown, location: surface.convert(outside, to: nil),
                modifierFlags: [], timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, eventNumber: 0, clickCount: 1, pressure: 1) else {
            throw Failure(reason: "Context actions did not intercept the outside click")
        }
        actions.mouseDown(with: click)
        guard actions.isHidden, window.firstResponder === view else {
            throw Failure(reason: "The outside click did not dismiss and restore focus")
        }
        try expose(row, in: surface, context: true)
        try messageAction("Add reaction", in: surface)
        try capture(surface, to: output.appendingPathComponent("nova-picker.png"))
        guard let thumb = window.firstResponder as? MessageActionButton, thumb.title == "Thumbs up" else {
            throw Failure(reason: "Reopened picker lost its first choice")
        }
        try chatKey(thumb, 36)
        guard window.firstResponder === view else {
            throw Failure(reason: "Choosing a reaction did not restore transcript focus")
        }
    }
}
