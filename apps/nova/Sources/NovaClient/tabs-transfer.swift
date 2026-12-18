import Foundation

extension Conversation {
    package var unsentText: [String: String] { drafts.unsentText }

    package func restoreTabs(_ snapshot: Tabs.Snapshot, drafts saved: [String: String]) {
        let available = Set(chats.map(\.id) + sidebar.tasks.compactMap(\.chatID))
        for (id, text) in saved where available.contains(id) && !drafts[id].hasContext {
            drafts[id].editText(text)
        }
        tabs.restore(snapshot, available: availablePages)
        didSelect()
    }

    private func chat(for destination: Destination) -> String? {
        switch destination {
        case .chat(let id): id
        case .task(let id): sidebar.tasks.first { $0.id == id }?.chatID
        default: nil
        }
    }

    package func canDetach(_ id: UUID) -> Bool {
        guard let page = tabs.pages.first(where: { $0.id == id }) else { return false }
        guard let chatID = chat(for: page.destination) else { return true }
        let draft = drafts[chatID]
        guard !draft.sending, !draft.preparingAttachments, !draft.failed else { return false }
        return !draft.hasContext || !tabs.pages.contains { $0.id != id && chat(for: $0.destination) == chatID }
    }

    package func moveTab(id: UUID, to target: Conversation, at index: Int, newWindow: Bool = false) -> Bool {
        guard target !== self, let server, let viewerID, canDetach(id),
            target.server?.id == server.id, target.viewerID == viewerID,
            let page = tabs.pages.first(where: { $0.id == id }),
            !newWindow || (target.tabs.pages.count == 1 && target.destination == .home),
            !target.tabs.pages.contains(where: { $0.id == id }),
            availablePages.contains(page.destination),
            target.availablePages.contains(page.destination)
        else { return false }
        if let chat = chat(for: page.destination), drafts[chat].hasContext {
            guard !target.drafts[chat].hasContext, !target.drafts[chat].sending else { return false }
            target.drafts[chat] = drafts[chat]
            drafts[chat] = Draft()
        }
        let previous = destination
        guard let moved = tabs.detach(id) else { return false }
        if newWindow { target.tabs = Tabs() }
        target.tabs.adopt(moved, at: index, available: target.availablePages)
        target.didSelect()
        if destination != previous { didSelect() } else { changed() }
        return true
    }
}
