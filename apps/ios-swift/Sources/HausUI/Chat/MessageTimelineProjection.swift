import Foundation

/// One Chat transcript row: the message, and how it joins the row above it.
///
/// The grouping lives in the row's item rather than being looked up while the
/// row draws, so the transcript can tell exactly which rows changed: a message
/// whose neighbour arrived or left re-hosts because its own entry changed.
struct MessageTimelineEntry: Identifiable, Equatable {
    let message: MessagePresentation
    let grouping: TranscriptRowGrouping
    let isFirst: Bool
    /// Part of the entry so a style change re-hosts every row it reaches.
    var style = TranscriptStyle.bubbles
    /// Set when the row holds what two Captains said to each other; `message`
    /// is then the first of it.
    var exchange: CaptainExchange?

    var id: String { message.id }

    /// The air above the row's message, under any divider that leads it. A
    /// divider carries its own.
    var topSpacing: CGFloat {
        guard !isFirst, grouping.divider == nil else { return 0 }
        switch style.layout {
        case .bubbles:
            return grouping.isContinuation ? TranscriptBubbleMetrics.followUpGap : TranscriptBubbleMetrics.authorGap
        case .assistant: return grouping.isContinuation ? 12 : 18
        }
    }
}

/// The per-page work the timeline needs, done once per page rather than once
/// per body.
///
/// The timeline's body runs on every frame of a drawer pan and every keyboard
/// inset step, with the same message array each time — the Store memoizes it —
/// so the comparison below is a storage-identity check and everything else is
/// a cached read. A screen owns one in `@State`; it is a cache, not state, so
/// filling it never invalidates the view.
@MainActor
final class MessageTimelineProjection {
    private(set) var messages: [MessagePresentation] = []
    private(set) var style = TranscriptStyle.bubbles
    private(set) var entries: [MessageTimelineEntry] = []
    private(set) var messageIDs: [String] = []
    private(set) var imagePages: [MessageAttachmentPresentation] = []
    private var exchanges: [MessageTimelineEntry] = []

    func update(_ messages: [MessagePresentation], style: TranscriptStyle = .bubbles) {
        guard messages != self.messages || style != self.style else { return }
        if messages != self.messages {
            messageIDs = messages.map(\.id)
            imagePages = AttachmentImagePages.pages(in: messages)
        }
        self.messages = messages
        self.style = style
        entries = Self.entries(for: messages, style: style)
        exchanges = entries.filter { $0.exchange != nil }
    }

    /// The row two Captains' message is folded into; nil for a message with a
    /// row of its own.
    func exchangeRow(holding messageID: String) -> MessageTimelineEntry? {
        exchanges.first { $0.exchange?.contains(messageID) == true }
    }

    /// The messages of this chat that the rows show.
    func messageIDs(inRows rowIDs: [String]) -> [String] {
        rowIDs.flatMap { rowID in
            exchanges.first { $0.id == rowID }?.exchange?.receivedIDs.reversed() ?? [rowID]
        }
    }

    nonisolated static func entries(
        for messages: [MessagePresentation],
        style: TranscriptStyle = .bubbles,
        calendar: Calendar = .current
    ) -> [MessageTimelineEntry] {
        if let owner = style.exchangeOwner {
            return entries(for: CaptainChatPlace.places(for: messages, owner: owner), style: style, calendar: calendar)
        }
        return messages.indices.map { index in
            MessageTimelineEntry(
                message: messages[index],
                grouping: TranscriptRowGrouping(
                    messages[index],
                    after: index > 0 ? messages[index - 1] : nil,
                    style: style,
                    calendar: calendar
                ),
                isFirst: index == 0,
                style: style
            )
        }
    }

    private nonisolated static func entries(
        for places: [CaptainChatPlace],
        style: TranscriptStyle,
        calendar: Calendar
    ) -> [MessageTimelineEntry] {
        var previous: CaptainChatPlace?
        return places.compactMap { place in
            defer { previous = place }
            guard let lead = place.lead else { return nil }
            var joinsPrevious = false
            if case .message = place, case .message = previous { joinsPrevious = true }
            var entry = MessageTimelineEntry(
                message: lead,
                grouping: TranscriptRowGrouping(
                    lead,
                    after: previous?.lead,
                    style: style,
                    calendar: calendar,
                    joinsPrevious: joinsPrevious
                ),
                isFirst: previous == nil,
                style: style
            )
            if case .exchange(let exchange) = place { entry.exchange = exchange }
            return entry
        }
    }
}
