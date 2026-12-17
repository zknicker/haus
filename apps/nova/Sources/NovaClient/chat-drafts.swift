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
        let attempt: ChatDrafts.Attempt
        package let error: String
        package var id: String { attempt.nonce }
        package var text: String { attempt.draft.text }
        package var attachments: [DraftAttachment] { attempt.draft.attachments }
        package var replyTarget: ChatMessage? { attempt.draft.replyTarget }
    }

    package var draft: Draft { chatID.map { drafts[$0] } ?? Draft() }
    package var failedSends: [FailedSend] { chatID.map { drafts.failures(for: $0) } ?? [] }
    package var pendingSend: (draft: Draft, nonce: String)? {
        guard let chatID, let attempt = drafts.sending(to: chatID), !attempt.committed else { return nil }
        return (attempt.draft, attempt.nonce)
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

    package func retryFailedSend(_ id: String) {
        guard let chatID, let ticket = scope.ticket, selected?.isReadOnly != true,
              let attempt = drafts.retry(id, chatID: chatID) else { return }
        deliver(attempt, chatID: chatID, ticket: ticket)
    }

    package func discardFailedSend(_ id: String) {
        guard let chatID, let attempt = drafts.discard(id, chatID: chatID) else { return }
        attachmentStaging.trash(attempt.draft.attachments)
        changed()
    }

    private func deliver(_ attempt: ChatDrafts.Attempt, chatID: String, ticket: ServerTicket) {
        changed()
        Task {
            do {
                let attachmentIDs = try await client.uploadDraftAttachments(
                    attempt.draft.attachments, serverID: ticket.serverID, chatID: chatID, sendNonce: attempt.nonce)
                guard scope.isCurrent(ticket) else {
                    attachmentStaging.trash(attempt.draft.attachments)
                    return
                }
                let input = attempt.input(serverID: ticket.serverID, chatID: chatID, attachmentIDs: attachmentIDs)
                let _: SendReceipt = try await IdempotentRetry.run { [client] in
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
            attachmentStaging.trash(attempt.draft.attachments)
            guard scope.isCurrent(ticket) else { return }
            drafts.finish(attempt.nonce, chatID: chatID)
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
        var restoreIntoComposer = true
        var committed = false

        func input(serverID: String, chatID: String, attachmentIDs: [String]) -> ChatSendInput {
            ChatSendInput(
                serverId: serverID, chatId: chatID, content: draft.sendText, nonce: nonce,
                attachmentIds: attachmentIDs, replyToMessageId: draft.replyTarget?.id)
        }
    }

    private var editable: [String: Conversation.Draft] = [:]
    private var failed: [String: [Conversation.FailedSend]] = [:]
    private var inFlight: [String: Attempt] = [:]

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

    var retainedAttachments: [DraftAttachment] {
        editable.values.flatMap(\.attachments) + failed.values.joined().flatMap(\.attachments)
    }

    mutating func begin(chatID: String) -> Attempt? {
        let original = self[chatID]
        guard original.canSend else { return nil }
        let attempt = Attempt(draft: original, nonce: original.retryNonce ?? UUID().uuidString)
        self[chatID] = Conversation.Draft()
        inFlight[chatID] = attempt
        return attempt
    }

    mutating func retry(_ id: String, chatID: String) -> Attempt? {
        guard !self[chatID].sending, var attempt = discard(id, chatID: chatID) else { return nil }
        attempt.restoreIntoComposer = false
        inFlight[chatID] = attempt
        return attempt
    }

    mutating func finish(_ nonce: String, chatID: String) {
        guard inFlight[chatID]?.nonce == nonce else { return }
        inFlight[chatID] = nil
    }

    @discardableResult mutating func fail(_ nonce: String, chatID: String, error: String) -> Bool {
        guard let attempt = inFlight[chatID], attempt.nonce == nonce, !attempt.committed else { return false }
        finish(nonce, chatID: chatID)
        if attempt.restoreIntoComposer && !self[chatID].hasContext {
            self[chatID] = attempt.draft
            self[chatID].retryNonce = attempt.nonce
            self[chatID].sendError = error
        } else {
            failed[chatID, default: []].append(.init(attempt: attempt, error: error))
        }
        return true
    }

    mutating func reconcile(_ messages: [ChatMessage], in scope: ChatScopeInput, viewerID: String) -> [DraftAttachment] {
        let chatID = scope.chatID
        let restored = self[chatID]
        guard restored.retryNonce != nil || failed[chatID]?.isEmpty == false || inFlight[chatID] != nil else { return [] }
        let nonces = Set(messages.compactMap { message -> String? in
            guard message.serverID == scope.serverID, message.chatID == chatID,
                  case .human(_, let userID) = message.author, userID == viewerID else { return nil }
            return message.nonce
        })

        if let nonce = inFlight[chatID]?.nonce, nonces.contains(nonce) {
            inFlight[chatID]?.committed = true
        }
        var attachments: [DraftAttachment] = []
        if let nonce = restored.retryNonce, nonces.contains(nonce) {
            self[chatID] = Conversation.Draft(imports: restored.imports)
            attachments = restored.attachments
        }
        failed[chatID]?.removeAll { row in
            guard nonces.contains(row.id) else { return false }
            attachments.append(contentsOf: row.attachments)
            return true
        }
        return attachments
    }

    mutating func discard(_ id: String, chatID: String) -> Attempt? {
        guard let index = failed[chatID]?.firstIndex(where: { $0.id == id }) else { return nil }
        return failed[chatID]?.remove(at: index).attempt
    }
}
