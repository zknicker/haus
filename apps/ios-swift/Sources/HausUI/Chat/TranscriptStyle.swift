import HausModels
import SwiftUI

/// How a transcript lays out its rows, chosen by the place it shows.
public struct TranscriptStyle: Hashable, Sendable {
    enum Layout: Hashable, Sendable {
        /// Messaging rows: Captains at the start edge with an avatar and a
        /// coloured name, people at the end edge in tinted bubbles.
        case bubbles
        /// Task chats: the Task agent writes plain prose under its run steps,
        /// and people's messages stay bubbles at the end edge.
        case assistant
    }

    let layout: Layout
    /// The dense regular width: bodies and names at desktop sizes.
    var isDense = false
    /// The Captain whose place this is: its colour fills the viewer's bubbles,
    /// and in a Task chat its messages are the prose.
    var ownerAgentID: String?
    var ownerTint: AgentTint?
    /// A two-person DM names nobody: the peer is the chat's title.
    var showsPeerNames = true
    /// Whether the owning Captain's bubbles carry its avatar and name.
    var showsOwnerIdentity = true
    /// The Captain whose chat this is. What it and another Captain say to each
    /// other folds into one row there (`CaptainExchange`).
    var exchangeOwner: MessageAuthorPresentation?

    /// Every place but a Task chat.
    public static let bubbles = TranscriptStyle(layout: .bubbles)
    /// A Task chat.
    public static let assistant = TranscriptStyle(layout: .assistant)

    /// The style a place's transcript draws in at this width.
    func atWidth(isDense: Bool) -> Self {
        var style = self
        style.isDense = isDense
        return style
    }

    /// This style in a place a Captain owns.
    public func owned(by agentID: String?, tint: AgentTint?) -> Self {
        var style = self
        style.ownerAgentID = agentID
        style.ownerTint = tint
        return style
    }

    func namingPeers(_ showsPeerNames: Bool) -> Self {
        var style = self
        style.showsPeerNames = showsPeerNames
        return style
    }

    /// A Captain DM leaves its own Captain's bubbles unlabeled: the header's identity already
    /// says who speaks.
    func namingOwner(_ showsOwnerIdentity: Bool) -> Self {
        var style = self
        style.showsOwnerIdentity = showsOwnerIdentity
        return style
    }

    func foldingExchanges(of owner: AgentPresentation) -> Self {
        var style = self
        style.exchangeOwner = MessageAuthorPresentation(
            id: owner.id,
            name: owner.name,
            avatarURL: owner.avatarURL,
            kind: .captain,
            tint: owner.tint
        )
        return style
    }

    /// The links under a message: every chat it led to, but not the Captains
    /// whose exchange already has a row here.
    func links(of message: MessagePresentation) -> [MessageChannelPost] {
        exchangeOwner == nil ? message.channelPosts : message.channelPosts.filter { $0.captain == nil }
    }

    /// Whether a Captain's bubble carries its avatar and name.
    func labelsCaptain(of message: MessagePresentation) -> Bool {
        showsOwnerIdentity || message.author.id != ownerAgentID
    }
}

/// Who a row speaks for: a person or a Captain.
enum TranscriptSpeaker: Equatable, Sendable {
    case person
    case captain

    /// The author's kind decides, so a Captain with no presence (deleted, or not yet listed)
    /// still speaks as a Captain.
    init(_ message: MessagePresentation) {
        self = message.author.kind == .captain ? .captain : .person
    }
}

extension EnvironmentValues {
    /// True inside a dense row: its body, mentions and cards draw at the
    /// dense scale. Rows live in table cells, so the row sets it itself.
    @Entry var denseTranscript = false
    /// True inside the viewer's own bubble, whose words take the ink its fill
    /// calls for.
    @Entry var isOnBubbleInk = false
    /// The page's scheme inside a bubble, whose own ink may differ. A code
    /// block there is a piece of the page; nil outside a bubble.
    @Entry var pageSchemeUnderBubble: ColorScheme?
}
