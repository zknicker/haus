import Foundation

/// How a Chat row joins the row above it: whether it opens a new day, whether
/// it follows the same author, and whether it states its inline-reply quote.
///
/// Bubbles follow desktop's `transcript-row-adjacency.ts`: the same author
/// within five minutes, on the same day, stacks under the row above without
/// repeating its name. A reply that follows its author's reply to the same
/// parent shares the quote above instead of repeating it; one that starts a
/// new quote opens a new group under its author's name.
///
/// The assistant layout (Task chats) continues a row when the same speaker
/// goes on without a break, and a centered time leads each new turn instead of
/// a day divider.
struct TranscriptRowGrouping: Equatable {
    let isContinuation: Bool
    let showsReplyReference: Bool
    /// The first row of a calendar day.
    let startsDay: Bool
    /// What leads the row: a day divider in bubbles, a time in the assistant layout.
    let divider: TranscriptRowDivider?

    static let continuationWindow: TimeInterval = 5 * 60
    /// The pause after which a turn the person opens states its time.
    static let turnWindow: TimeInterval = 5 * 60
    /// The pause after which any assistant row states its time.
    static let quietWindow: TimeInterval = 60 * 60

    init(
        _ message: MessagePresentation,
        after previous: MessagePresentation?,
        style: TranscriptStyle = .bubbles,
        calendar: Calendar = .current,
        joinsPrevious: Bool = true
    ) {
        let parentID = message.inlineReply?.id
        let startsDay = previous.map {
            !calendar.isDate($0.createdAt, inSameDayAs: message.createdAt)
        } ?? true
        self.startsDay = startsDay

        switch style.layout {
        case .bubbles:
            divider = startsDay ? .day : nil
            let sameAuthorNearby = previous.map {
                joinsPrevious
                    && !startsDay
                    && $0.author.id == message.author.id
                    && $0.author.kind == message.author.kind
                    && message.createdAt.timeIntervalSince($0.createdAt) <= Self.continuationWindow
                    && message.cause == nil
            } ?? false
            let sharesQuote = sameAuthorNearby && parentID != nil && previous?.inlineReply?.id == parentID
            isContinuation = sameAuthorNearby && (parentID == nil || sharesQuote)
            showsReplyReference = parentID != nil && !sharesQuote
        case .assistant:
            let repeatsReference = previous.map {
                parentID != nil && parentID == $0.inlineReply?.id && $0.author.id == message.author.id
            } ?? false
            let showsReplyReference = parentID != nil && !repeatsReference
            let showsTime = Self.assistantShowsTime(message, after: previous, startsDay: startsDay)
            self.showsReplyReference = showsReplyReference
            divider = showsTime ? .time : nil
            isContinuation = previous.map {
                !showsTime
                    && !showsReplyReference
                    && message.cause == nil
                    && TranscriptSpeaker($0) == TranscriptSpeaker(message)
            } ?? false
        }
    }

    /// A turn opens when the person speaks after a Captain. It states its
    /// time after a pause, and any row does after a long quiet or a new day.
    private static func assistantShowsTime(
        _ message: MessagePresentation,
        after previous: MessagePresentation?,
        startsDay: Bool
    ) -> Bool {
        guard let previous else { return true }
        if startsDay { return true }
        let gap = message.createdAt.timeIntervalSince(previous.createdAt)
        if gap >= quietWindow { return true }
        let opensTurn = TranscriptSpeaker(message) == .person && TranscriptSpeaker(previous) != .person
        return opensTurn && gap >= turnWindow
    }
}

/// The rule that leads a transcript row.
enum TranscriptRowDivider: Equatable, Sendable {
    /// The day chip between hairlines.
    case day
    /// The assistant layout's centered turn time.
    case time
}
