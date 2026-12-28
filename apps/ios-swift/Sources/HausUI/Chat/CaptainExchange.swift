import Foundation

/// Something a message led its chat's Captain to say in another Captain's chat.
public struct CaptainPostPresentation: Hashable, Sendable {
    public let recipient: MessageAuthorPresentation
    public let message: MessagePresentation

    public init(recipient: MessageAuthorPresentation, message: MessagePresentation) {
        self.recipient = recipient
        self.message = message
    }
}

/// Everything two Captains said to each other between two messages of the
/// chat, drawn as one row.
struct CaptainExchange: Equatable {
    struct Line: Identifiable, Equatable {
        let message: MessagePresentation
        /// Posted in this chat by the other Captain, so it counts as unread here.
        let isReceived: Bool

        var id: String { message.id }
    }

    let owner: MessageAuthorPresentation
    let other: MessageAuthorPresentation
    let lines: [Line]

    var latest: String {
        guard let content = lines.last?.message.content else { return "" }
        let line = RichMessageParser.oneLinePreview(content)
        return line.isEmpty ? "Attachment" : line
    }

    var countLabel: String {
        lines.count == 1 ? "1 message" : "\(lines.count) messages"
    }

    var receivedIDs: [String] {
        lines.filter(\.isReceived).map(\.id)
    }

    func contains(_ messageID: String) -> Bool {
        lines.contains { $0.id == messageID }
    }

    func isOpen(in openLineIDs: Set<String>) -> Bool {
        lines.contains { openLineIDs.contains($0.id) }
    }
}

/// One place in a Captain chat's transcript.
enum CaptainChatPlace: Equatable {
    case message(MessagePresentation)
    case exchange(CaptainExchange)

    /// The message the row is placed, dated and identified by.
    var lead: MessagePresentation? {
        switch self {
        case .message(let message): message
        case .exchange(let exchange): exchange.lines.first?.message
        }
    }

    /// Folds what `owner` sent other Captains and what they posted here into
    /// one place per Captain, starting anew once the person or `owner` speaks.
    static func places(for messages: [MessagePresentation], owner: MessageAuthorPresentation) -> [CaptainChatPlace] {
        var grouping = CaptainExchangeGrouping(owner: owner)
        var waiting = messages.flatMap(\.captainPosts).sorted { $0.message.createdAt < $1.message.createdAt }[...]
        for message in messages {
            while let post = waiting.first, post.message.createdAt < message.createdAt {
                grouping.add(.init(message: post.message, isReceived: false), with: post.recipient)
                waiting.removeFirst()
            }
            if message.author.kind == .captain, message.author.id != owner.id {
                grouping.add(.init(message: message, isReceived: true), with: message.author)
            } else {
                grouping.speak(message)
            }
        }
        for post in waiting {
            grouping.add(.init(message: post.message, isReceived: false), with: post.recipient)
        }
        return grouping.places
    }
}

private struct CaptainExchangeGrouping {
    let owner: MessageAuthorPresentation
    private(set) var places: [CaptainChatPlace] = []
    private var openIndices: [String: Int] = [:]

    init(owner: MessageAuthorPresentation) {
        self.owner = owner
    }

    mutating func speak(_ message: MessagePresentation) {
        places.append(.message(message))
        openIndices = [:]
    }

    mutating func add(_ line: CaptainExchange.Line, with other: MessageAuthorPresentation) {
        if let index = openIndices[other.id], case .exchange(let open) = places[index] {
            places[index] = .exchange(CaptainExchange(owner: owner, other: open.other, lines: open.lines + [line]))
            return
        }
        openIndices[other.id] = places.count
        places.append(.exchange(CaptainExchange(owner: owner, other: other, lines: [line])))
    }
}
