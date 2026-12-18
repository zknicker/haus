import Foundation
import HausAppModel
import HausModels
import HausTransport

extension Conversation {
    package struct Draft {
        package var text = ""
        package var replyTarget: ChatMessage?
        package var attachments: [DraftAttachment] = []
        package fileprivate(set) var sending = false
        package var sendError: String?
        package var attachmentError: String?
        var retryNonce: String?
        var imports = 0

        package var preparingAttachments: Bool { imports > 0 }
        package var failed: Bool { !sending && sendError != nil }
        package var failedNonce: String? { failed ? retryNonce : nil }
        package var canSend: Bool {
            !sending && !preparingAttachments && (!sendText.isEmpty || !attachments.isEmpty)
        }

        var hasContext: Bool {
            !text.isEmpty || replyTarget != nil || !attachments.isEmpty || preparingAttachments
        }

        mutating func editText(_ value: String) {
            let previous = sendText
            text = value
            if !previous.utf8.elementsEqual(sendText.utf8) { revise() }
        }

        mutating func revise() {
            retryNonce = nil
            sendError = nil
        }

        fileprivate var sendText: String { text.trimmingCharacters(in: Self.sendWhitespace) }

        // chat.send trims content with JavaScript's String.trim().
        private static let sendWhitespace = CharacterSet(charactersIn:
            "\u{9}\u{A}\u{B}\u{C}\u{D} \u{A0}\u{1680}\u{2000}\u{2001}\u{2002}\u{2003}\u{2004}\u{2005}"
            + "\u{2006}\u{2007}\u{2008}\u{2009}\u{200A}\u{2028}\u{2029}\u{202F}\u{205F}\u{3000}\u{FEFF}")
    }

    package struct FailedSend: Identifiable {
        let draft: Draft
        package let id: String
        package var error: String? { draft.sendError }
        package var text: String { draft.text }
        package var attachments: [DraftAttachment] { draft.attachments }
        package var replyTarget: ChatMessage? { draft.replyTarget }

        init(_ draft: Draft) {
            self.draft = draft
            id = draft.retryNonce ?? UUID().uuidString
        }
    }

    package var draft: Draft { chatID.map { drafts[$0] } ?? Draft() }
    package var failedSends: [FailedSend] { chatID.map { drafts.failures(for: $0) } ?? [] }
    package var submittingNonce: String? {
        guard let chatID, let attempt = drafts.sending(to: chatID), !attempt.committed else { return nil }
        return attempt.nonce
    }

    package var pendingSends: [(draft: Draft, nonce: String, createdAt: Date)] {
        guard let chatID else { return [] }
        return drafts.pending(in: chatID).map { ($0.draft, $0.nonce, $0.createdAt) }
    }

    package func edit(_ text: String) {
        guard let chatID else { return }
        let previous = drafts[chatID]
        guard !previous.text.utf8.elementsEqual(text.utf8) else { return }
        drafts[chatID].editText(text)
        if previous.sendError != draft.sendError || previous.canSend != draft.canSend { changed() }
    }

    package func beginReply(to messageID: String) {
        guard let chatID, selected?.isReadOnly != true,
              let parent = messages?.first(where: { $0.id == messageID }),
              draft.replyTarget?.id != parent.id else { return }
        drafts[chatID].replyTarget = parent
        drafts[chatID].revise()
        changed()
    }

    package func cancelReply() {
        guard let chatID, draft.replyTarget != nil else { return }
        drafts[chatID].replyTarget = nil
        drafts[chatID].revise()
        changed()
    }

    package func send() {
        guard let chatID, let ticket = scope.ticket, selected?.isReadOnly != true,
              let attempt = drafts.begin(chatID: chatID) else { return }
        deliver(attempt, chatID: chatID, ticket: ticket)
    }

    @discardableResult package func restoreFailedSend(_ id: String) -> Bool {
        guard let chatID, selected?.isReadOnly != true, drafts.restore(id, chatID: chatID) else { return false }
        changed()
        return true
    }

    package func discardFailedSend(_ id: String) {
        guard let chatID, let recovered = drafts.discard(id, chatID: chatID) else { return }
        attachmentStaging.trash(recovered.attachments)
        changed()
    }

    private func deliver(_ attempt: ChatDrafts.Attempt, chatID: String, ticket: ServerTicket) {
        changed()
        Task {
            var receipt: SendReceipt?
            do {
                let attachmentIDs = try await client.uploadDraftAttachments(
                    attempt.draft.attachments, serverID: ticket.serverID, chatID: chatID, sendNonce: attempt.nonce)
                guard scope.isCurrent(ticket) else {
                    attachmentStaging.trash(attempt.draft.attachments)
                    return
                }
                let input = attempt.input(serverID: ticket.serverID, chatID: chatID, attachmentIDs: attachmentIDs)
                receipt = try await IdempotentRetry.run { [client] in
                    try await client.mutation("chat.send", input: input)
                }
            } catch {
                guard scope.isCurrent(ticket) else {
                    attachmentStaging.trash(attempt.draft.attachments)
                    return
                }
                if drafts.fail(attempt.nonce, chatID: chatID, error: error.localizedDescription) {
                    print("Send failed", error.localizedDescription)
                    changed()
                    return
                }
            }
            guard scope.isCurrent(ticket) else {
                attachmentStaging.trash(attempt.draft.attachments)
                return
            }
            let released = drafts.finish(attempt.nonce, chatID: chatID, sequence: receipt?.message.sequence)
            attachmentStaging.trash(released)
            if self.chatID == chatID && isBrowsingHistory {
                showLatestMessages()
            } else if self.chatID == chatID {
                loadMessages()
            }
            changed()
        }
    }
}

struct ChatDrafts {
    struct Attempt {
        let draft: Conversation.Draft
        let nonce: String
        let createdAt: Date
        enum Confirmation: Equatable { case pending, beyondWindow(Int), displayed }
        var confirmation = Confirmation.pending
        var committed: Bool { confirmation != .pending }

        func input(serverID: String, chatID: String, attachmentIDs: [String]) -> ChatSendInput {
            ChatSendInput(
                serverId: serverID, chatId: chatID, content: draft.sendText, nonce: nonce,
                attachmentIds: attachmentIDs, replyToMessageId: draft.replyTarget?.id)
        }
    }

    var unsentText: [String: String] {
        editable.compactMapValues { $0.text.isEmpty || $0.retryNonce != nil ? nil : $0.text }
    }

    private var editable: [String: Conversation.Draft] = [:]
    private var failed: [String: [Conversation.FailedSend]] = [:]
    private var inFlight: [String: Attempt] = [:]
    private var awaitingPage: [String: [(attempt: Attempt, sequence: Int)]] = [:]

    subscript(chatID: String) -> Conversation.Draft {
        get {
            var draft = editable[chatID] ?? Conversation.Draft()
            draft.sending = inFlight[chatID] != nil
            return draft
        }
        set { editable[chatID] = newValue }
    }

    func failures(for chatID: String) -> [Conversation.FailedSend] { failed[chatID] ?? [] }
    func sending(to chatID: String) -> Attempt? { inFlight[chatID] }

    func pending(in chatID: String) -> [Attempt] {
        var rows = awaitingPage[chatID]?.map(\.attempt) ?? []
        if let attempt = inFlight[chatID], attempt.confirmation != .displayed { rows.append(attempt) }
        return rows
    }

    var retainedAttachments: [DraftAttachment] {
        editable.values.flatMap(\.attachments) + failed.values.joined().flatMap(\.attachments)
            + awaitingPage.values.joined().flatMap { $0.attempt.draft.attachments }
    }

    mutating func begin(chatID: String) -> Attempt? {
        let original = self[chatID]
        guard original.canSend else { return nil }
        let attempt = Attempt(draft: original, nonce: original.retryNonce ?? UUID().uuidString, createdAt: Date())
        self[chatID] = Conversation.Draft()
        inFlight[chatID] = attempt
        return attempt
    }

    mutating func restore(_ id: String, chatID: String) -> Bool {
        let current = self[chatID]
        guard !current.sending, !current.preparingAttachments,
              let recovered = discard(id, chatID: chatID) else { return false }
        self[chatID] = recovered.draft
        if current.hasContext {
            failed[chatID, default: []].append(.init(current))
        }
        return true
    }

    // A receipt frees the editor for another send. The row and its local files
    // survive a chat switch until the transcript window accounts for that sequence.
    mutating func finish(_ nonce: String, chatID: String, sequence: Int?) -> [DraftAttachment] {
        guard let attempt = inFlight[chatID], attempt.nonce == nonce else { return [] }
        inFlight[chatID] = nil
        switch attempt.confirmation {
        case .displayed: return attempt.draft.attachments
        case .beyondWindow(let confirmed): awaitingPage[chatID, default: []].append((attempt, confirmed))
        case .pending:
            guard let sequence else { return attempt.draft.attachments }
            awaitingPage[chatID, default: []].append((attempt, sequence))
        }
        return []
    }

    @discardableResult mutating func fail(_ nonce: String, chatID: String, error: String) -> Bool {
        guard let attempt = inFlight[chatID], attempt.nonce == nonce, !attempt.committed else { return false }
        inFlight[chatID] = nil
        var recovered = attempt.draft
        recovered.retryNonce = attempt.nonce
        recovered.sendError = error
        if !self[chatID].hasContext {
            self[chatID] = recovered
        } else {
            failed[chatID, default: []].append(.init(recovered))
        }
        return true
    }

    mutating func reconcile(
        _ messages: [ChatMessage], in scope: ChatScopeInput, viewerID: String, displayedThrough: Int
    ) -> [DraftAttachment] {
        let chatID = scope.chatID
        let restored = self[chatID]
        guard restored.retryNonce != nil || failed[chatID]?.isEmpty == false || inFlight[chatID] != nil
            || awaitingPage[chatID]?.isEmpty == false else { return [] }
        var confirmed = [String: ChatMessage]()
        for message in messages where message.serverID == scope.serverID && message.chatID == chatID {
            guard case .human(_, let userID) = message.author, userID == viewerID else { continue }
            confirmed[message.nonce] = message
        }
        if let attempt = inFlight[chatID], attempt.confirmation != .displayed, let message = confirmed[attempt.nonce] {
            inFlight[chatID]?.confirmation = message.sequence <= displayedThrough ? .displayed : .beyondWindow(message.sequence)
        }
        // A connection error can restore a draft before the page confirms it.
        // Retire the retry immediately and give its files the same handoff as a receipt.
        func recovered(_ draft: Conversation.Draft) -> Bool {
            guard let nonce = draft.retryNonce, let message = confirmed[nonce] else { return false }
            let attempt = Attempt(draft: draft, nonce: nonce, createdAt: message.createdAt)
            awaitingPage[chatID, default: []].append((attempt, message.sequence))
            return true
        }
        if recovered(restored) { self[chatID] = Conversation.Draft(imports: restored.imports) }
        failed[chatID]?.removeAll { recovered($0.draft) }
        var attachments: [DraftAttachment] = []
        let first = messages.first { $0.serverID == scope.serverID && $0.chatID == chatID }?.sequence
        awaitingPage[chatID]?.removeAll { row in
            guard row.sequence <= displayedThrough,
                  confirmed[row.attempt.nonce] != nil || (first ?? 0) > row.sequence else { return false }
            attachments.append(contentsOf: row.attempt.draft.attachments)
            return true
        }
        return attachments
    }

    mutating func discard(_ id: String, chatID: String) -> Conversation.FailedSend? {
        guard let index = failed[chatID]?.firstIndex(where: { $0.id == id }) else { return nil }
        return failed[chatID]?.remove(at: index)
    }
}
