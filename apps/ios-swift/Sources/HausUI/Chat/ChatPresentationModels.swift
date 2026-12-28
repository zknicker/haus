import Foundation
import HausModels

public enum AgentPresence: String, Sendable {
    case error
    case idle
    case offline
    case stopped
    case working
}

public struct AgentPresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let avatarURL: URL?
    public let presence: AgentPresence
    /// The Agent's resolved colour; nil draws the accent.
    public let tint: AgentTint?

    public init(id: String, name: String, avatarURL: URL?, presence: AgentPresence, tint: AgentTint? = nil) {
        self.id = id
        self.name = name
        self.avatarURL = avatarURL
        self.presence = presence
        self.tint = tint
    }
}

public enum AgentActivityState: Hashable, Sendable {
    case active
    case completed
    case failed
}

public struct AgentActivityPresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let occurredAt: Date
    public let state: AgentActivityState

    public init(id: String, title: String, occurredAt: Date, state: AgentActivityState) {
        self.id = id
        self.title = title
        self.occurredAt = occurredAt
        self.state = state
    }
}

public enum ChatKind: Hashable, Sendable {
    case channel
    /// A Captain's one shared chat.
    case captainChat(AgentPresentation)
    case humanDirectMessage(HumanPresentation)
}


public struct ChatPresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let title: String
    public let kind: ChatKind
    public let unreadCount: Int

    public init(id: String, title: String, kind: ChatKind, unreadCount: Int = 0) {
        self.id = id
        self.title = title
        self.kind = kind
        self.unreadCount = unreadCount
    }
}

/// Who wrote a message: a Captain (an Agent on the wire) or a person.
public enum MessageAuthorKind: Hashable, Sendable {
    case person
    case captain
}

public struct MessageAuthorPresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let avatarURL: URL?
    public let presence: AgentPresence?
    /// From the message's author, never from presence: a deleted Captain has no presence but
    /// still wrote as a Captain.
    public let kind: MessageAuthorKind
    /// A Captain's resolved colour: its name ink and the tint of people's bubbles in its chat.
    public let tint: AgentTint?
    /// The person reading: their bubbles take the chat's tint and no name.
    public let isViewer: Bool

    public init(
        id: String,
        name: String,
        avatarURL: URL?,
        presence: AgentPresence? = nil,
        kind: MessageAuthorKind = .person,
        tint: AgentTint? = nil,
        isViewer: Bool = false
    ) {
        self.id = id
        self.name = name
        self.avatarURL = avatarURL
        self.presence = presence
        self.kind = kind
        self.tint = tint
        self.isViewer = isViewer
    }
}

/// The compact parent snapshot shown above an inline reply. It is intentionally
/// a presentation value: the Server's reply reference has already resolved its
/// author against the same directory snapshot used by the message row.
public struct MessageReplyReferencePresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let author: MessageAuthorPresentation
    public let content: String
    public let createdAt: Date
    public let sequence: Int?
    /// One line of the parent, read the way the App's `messagePreviewLine`
    /// reads it, parsed once rather than on every body pass.
    public let excerpt: String

    public init(
        id: String,
        author: MessageAuthorPresentation,
        content: String,
        createdAt: Date,
        sequence: Int? = nil
    ) {
        self.id = id
        self.author = author
        self.content = content
        self.createdAt = createdAt
        self.sequence = sequence
        let line = RichMessageParser.oneLinePreview(content)
        excerpt = line.isEmpty ? "Attachment" : line
    }
}

public struct MessagePresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let author: MessageAuthorPresentation
    public let content: String
    public let createdAt: Date
    /// The Server sequence is available for durable Chat rows and lets a
    /// parent jump stop paging as soon as the referenced history range has
    /// been exhausted. Synthetic rows leave it nil.
    public let sequence: Int?
    public let attachments: [MessageAttachmentPresentation]
    /// The direct parent context for an inline reply, when this message was
    /// posted in a Channel or DM as a reply to another message.
    public let inlineReply: MessageReplyReferencePresentation?
    public let claim: ClaimPresentation?
    public let isPending: Bool
    /// A pending row whose send did not reach Server: the viewer's own row,
    /// marked "Not sent", until they retry or delete it.
    public let isSendFailed: Bool
    /// Why Server refused a failed send, in its own words, when it said.
    public let sendRefusal: String?
    /// The refused send mentions someone outside its channel, so adding them
    /// lets it go.
    public let canAddAndSend: Bool
    /// Grouped emoji reactions in the Server's order, reactors resolved.
    public let reactions: [MessageReactionPresentation]
    /// What the row draws: the prose read as Markdown blocks.
    public let richBlocks: [RichMessageBlock]
    /// What the row says with its ```visual fences taken out — the web's
    /// placement, where every text segment concatenates into one prose block
    /// above the cards.
    public let prose: String
    /// The fences this message drew, in the order it wrote them.
    public let visuals: [VisualSegment]
    /// The workspace pages this message linked with ```page fences.
    public let artifacts: [ArtifactSegment]
    /// The Reminder or Trigger fire this message answers, when it answers one.
    public let cause: MessageCausePresentation?
    /// The channel posts this message led to, in the Server's order.
    public let channelPosts: [MessageChannelPost]
    /// What this message led the chat's Captain to say to other Captains.
    public let captainPosts: [CaptainPostPresentation]
    public let tasks: [TaskPreviewPresentation]
    /// The Decision this Message carries, drawn as its card in place of the
    /// Markdown fallback the Message's text holds.
    public let decision: DecisionCardPresentation?
    /// The run that wrote it, on an Agent's message: a Task chat hangs that run's steps above it.
    public let runID: String?

    public init(
        id: String,
        author: MessageAuthorPresentation,
        content: String,
        createdAt: Date,
        attachments: [MessageAttachmentPresentation] = [],
        sequence: Int? = nil,
        inlineReply: MessageReplyReferencePresentation? = nil,
        claim: ClaimPresentation? = nil,
        isPending: Bool = false,
        isSendFailed: Bool = false,
        sendRefusal: String? = nil,
        canAddAndSend: Bool = false,
        reactions: [MessageReactionPresentation] = [],
        richBlocks: [RichMessageBlock]? = nil,
        visualBody: VisualMessageBody? = nil,
        cause: MessageCausePresentation? = nil,
        channelPosts: [MessageChannelPost] = [],
        captainPosts: [CaptainPostPresentation] = [],
        tasks: [TaskPreviewPresentation] = [],
        decision: DecisionCardPresentation? = nil,
        runID: String? = nil
    ) {
        self.tasks = tasks
        self.decision = decision
        self.runID = runID
        let body = Self.body(content: content)
        // Fences are split off the resolved body before anything renders it:
        // the message content IS the visual, and the prose above the cards is
        // what the text surfaces get. An adapter that needed the prose to parse
        // mentions has already split this exact body and hands the split in, so
        // the fence grammar runs once per message.
        let fenced = visualBody ?? VisualFence.body(body)
        self.id = id
        self.author = author
        self.content = body
        self.createdAt = createdAt
        self.attachments = attachments
        self.sequence = sequence
        self.inlineReply = inlineReply
        self.claim = claim
        self.isPending = isPending
        self.isSendFailed = isPending && isSendFailed
        self.sendRefusal = self.isSendFailed ? sendRefusal : nil
        self.canAddAndSend = self.sendRefusal != nil && canAddAndSend
        self.reactions = reactions
        // Blocks handed in were parsed from whatever body the caller resolved,
        // so they are trusted when they describe this one; a trim that changes
        // the string leaves them describing a body that no longer exists, so it
        // falls back to a parse with no identity to resolve. An adapter that can
        // resolve mentions calls `body(content:)` itself and hands both in, so a
        // trimmed body still renders its mentions as chips.
        self.prose = decision == nil ? fenced.prose : ""
        self.visuals = decision == nil ? fenced.visuals : []
        self.artifacts = fenced.artifacts
        self.cause = cause
        self.channelPosts = channelPosts
        self.captainPosts = captainPosts
        self.richBlocks = decision != nil ? []
            : body == content
            ? richBlocks ?? RichMessageBlockParser.blocks(fenced.prose) { _, _, _ in nil }
            : RichMessageBlockParser.blocks(fenced.prose) { _, _, _ in nil }
    }

    /// The resolved body together with its fence split. An adapter that needs
    /// the prose to parse mentions resolves both here and hands the split back
    /// to `init`, so the fence grammar runs once per message.
    public static func resolvedBody(content: String) -> (body: String, visuals: VisualMessageBody) {
        let resolved = body(content: content)
        return (resolved, VisualFence.body(resolved))
    }

    /// The Message body as the transcript draws it.
    ///
    /// Edge whitespace is never layout. An Agent's reply routinely ends in a
    /// newline, and a `Text` that keeps it paints a blank line under the body —
    /// a whole text line of phantom gap before the next row and before the
    /// untouched, and interior blank lines stay as they were written.
    public static func body(content: String) -> String {
        content.trimmingCharacters(in: .whitespacesAndNewlines)
    }
}

public struct TaskMessagePreviewPresentation: Identifiable, Hashable, Sendable {
    public let id: String
    public let author: MessageAuthorPresentation
    public let content: String
    public let createdAt: Date

    public init(
        id: String,
        author: MessageAuthorPresentation,
        content: String,
        createdAt: Date
    ) {
        self.id = id
        self.author = author
        self.content = content
        self.createdAt = createdAt
    }
}

public struct ServerPresentation: Hashable, Sendable {
    public let name: String

    public init(name: String) {
        self.name = name
    }
}
