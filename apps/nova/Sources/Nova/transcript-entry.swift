import Foundation
import HausModels
import NovaClient

/// The same text layout accepts a Server message or a local send. Only Server rows
/// have an id, contribute to the read cursor, or offer message actions.
struct TranscriptEntry: Equatable {
    struct Quote: Equatable {
        let id, content: String
        let author: ChatAuthor
    }

    let posted: ChatMessage?
    let author: ChatAuthor
    let nonce, content: String
    let createdAt: Date
    let quote: Quote?
    let attachments: [AttachmentMetadata]
    let staged: [DraftAttachment]
    var id: String? { posted?.id }

    init(_ message: ChatMessage) {
        posted = message
        author = message.author
        nonce = message.nonce
        content = message.content
        createdAt = message.createdAt
        quote = message.reply.map { .init(id: $0.parent.id, content: $0.parent.content, author: $0.parent.author) }
        attachments = message.attachments
        staged = []
    }

    init(_ draft: Conversation.Draft, nonce: String, viewer: String) {
        posted = nil
        author = .human(profile: nil, userID: viewer)
        self.nonce = nonce
        content = draft.text
        createdAt = Date()
        quote = draft.replyTarget.map { .init(id: $0.id, content: $0.content, author: $0.author) }
        attachments = draft.attachments.map {
            AttachmentMetadata(filename: $0.filename, id: $0.id, mediaType: $0.mediaType, sizeBytes: $0.sizeBytes)
        }
        staged = draft.attachments
    }

    func follows(_ other: Self?) -> Bool {
        guard let other, let id = author.id, id == other.author.id, author.person == other.author.person,
            createdAt.timeIntervalSince(other.createdAt) <= 300
        else { return false }
        return quote == nil || quote?.id == other.quote?.id
    }

    func sameRow(as other: Self) -> Bool {
        if let id, let otherID = other.id { return id == otherID }
        return nonce == other.nonce && author.person && other.author.person && author.id == other.author.id
    }
}

extension Transcript {
    /// A receipt and its canonical page can arrive in either order.
    func reconcile(_ previous: [TranscriptEntry], with messages: [ChatMessage], in client: Conversation) -> ([TranscriptEntry], Bool) {
        guard let viewer = client.viewerID, let chat = client.chatID, let server = client.server?.id else {
            return ([], false)
        }
        var outgoing = previous
        outgoing.removeAll { row in
            if let message = messages.first(where: {
                $0.nonce == row.nonce && $0.serverID == server && $0.chatID == chat &&
                    $0.author.person && $0.author.id == viewer
            }) {
                media.confirm(row.staged, as: message.attachments)
                return true
            }
            return client.failedSends.contains { $0.id == row.nonce } ||
                row.nonce == client.draft.failedNonce
        }
        guard let send = client.pendingSend, !outgoing.contains(where: { $0.nonce == send.nonce }) else {
            return (outgoing, false)
        }
        outgoing.append(TranscriptEntry(send.draft, nonce: send.nonce, viewer: viewer))
        return (outgoing, true)
    }
}
