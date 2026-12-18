import Foundation
import HausModels
import NovaClient

extension DraftAttachment {
    var metadata: AttachmentMetadata {
        AttachmentMetadata(filename: filename, id: id, mediaType: mediaType, sizeBytes: sizeBytes)
    }
}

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
    var tasks: [TaskBranch] = []
    var id: String? { posted?.id }

    /// `questions` maps a Decision Message's id to its question, so an answer's quote
    /// names the Decision instead of the Markdown fallback its Message text holds.
    init(_ message: ChatMessage, tasks: [TaskBranch] = [], questions: [String: String] = [:]) {
        self.tasks = tasks
        posted = message
        author = message.author
        nonce = message.nonce
        content = message.content
        createdAt = message.createdAt
        quote = message.reply.map { reply in
            let parent = reply.parent
            let excerpt = questions[parent.id].map { "Decision · " + $0 } ?? parent.content
            return .init(id: parent.id, content: excerpt, author: parent.author)
        }
        attachments = message.attachments
        staged = []
    }

    init(_ draft: Conversation.Draft, nonce: String, createdAt: Date, viewer: String) {
        posted = nil
        author = .human(profile: nil, userID: viewer)
        self.nonce = nonce
        content = draft.text
        self.createdAt = createdAt
        quote = draft.replyTarget.map { .init(id: $0.id, content: $0.content, author: $0.author) }
        attachments = draft.attachments.map(\.metadata)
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
        for row in previous where !row.staged.isEmpty {
            if let message = messages.first(where: {
                $0.nonce == row.nonce && $0.serverID == server && $0.chatID == chat &&
                    $0.author.person && $0.author.id == viewer
            }) {
                media.confirm(row.staged, as: message.attachments)
            }
        }
        let outgoing = client.pendingSends.map {
            TranscriptEntry($0.draft, nonce: $0.nonce, createdAt: $0.createdAt, viewer: viewer)
        }
        let submitted = client.submittingNonce.map { nonce in !previous.contains { $0.nonce == nonce } } ?? false
        return (outgoing, submitted)
    }
}
