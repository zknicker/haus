import Foundation

/// One row in a lifted message's menu.
enum MessageAction: Hashable, Identifiable, Sendable {
    case reply
    case copyText
    case selectText
    case viewTurnDetails

    var id: Self { self }

    var title: String {
        switch self {
        case .reply: "Reply"
        case .copyText: "Copy"
        case .selectText: "Select Text"
        case .viewTurnDetails: "View Turn Details"
        }
    }

    var systemImage: String {
        switch self {
        case .reply: "arrowshape.turn.up.left"
        case .copyText: "doc.on.doc"
        case .selectText: "selection.pin.in.out"
        case .viewTurnDetails: "list.bullet.rectangle"
        }
    }
}

/// What a lifted message offers: the pure mapping from a message and its
/// screen's abilities to rows, kept apart from the views so it can be tested.
enum MessageActionMenu {
    /// Quick tiles beside the smiley button.
    static let quickTileCount = 6

    /// Action groups, divided in the menu: Reply, Copy, and Select Text as
    /// iMessage leads, then the turn a Captain's reply came from.
    static func groups(
        for message: MessagePresentation,
        canReplyInline: Bool,
        canViewTurnDetails: Bool = false
    ) -> [[MessageAction]] {
        var lead: [MessageAction] = []
        if canReplyInline { lead.append(.reply) }
        // A body is drawn block by block and a selection cannot cross two text
        // views, so copying and selecting the whole message are the menu's job.
        if !message.prose.isEmpty { lead += [.copyText, .selectText] }
        let tracing: [MessageAction] = canViewTurnDetails && message.author.kind == .captain ? [.viewTurnDetails] : []
        return [lead, tracing].filter { !$0.isEmpty }
    }

    /// The quick tiles: the head of the viewer's frequently used emoji.
    static func quickTiles(frequent: [String]) -> [String] {
        Array(frequent.prefix(quickTileCount))
    }

    /// Every sticker, the viewer's own first, each run in pile order.
    static func reactorRows(_ entries: [ReactionSticker]) -> [ReactionSticker] {
        entries.filter(\.reactor.isViewer) + entries.filter { !$0.reactor.isViewer }
    }

    /// "6 reactions · You, Blippy, Cove", or nil when nobody has reacted.
    static func reactorSummary(_ entries: [ReactionSticker]) -> (count: String, names: String)? {
        guard !entries.isEmpty else { return nil }
        let names = reactorRows(entries).map(\.reactor.name).reduce(into: [String]()) { names, name in
            if !names.contains(name) { names.append(name) }
        }
        let count = entries.count == 1 ? "1 reaction" : "\(entries.count) reactions"
        return (count, names.joined(separator: ", "))
    }
}
