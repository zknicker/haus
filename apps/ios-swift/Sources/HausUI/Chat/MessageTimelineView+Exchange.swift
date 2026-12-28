import SwiftUI

/// The rows that hold what two Captains said to each other: opening them,
/// finding the message under a finger, and landing on one of their messages.
extension MessageTimelineView {
    func exchangeRow(_ exchange: CaptainExchange, entry: MessageTimelineEntry) -> some View {
        TranscriptBubbleColumn(edge: .leading, fills: true) {
            CaptainExchangeRow(
                exchange: exchange,
                isOpen: exchange.isOpen(in: openLineIDs),
                onToggle: { toggle(exchange, rowID: entry.id) },
                line: { line in
                    messageRow(
                        line.message,
                        entry: entry,
                        accessibilityActions: line.isReceived ? rowAccessibilityActions(for: line.message, style: .assistant) : .none,
                        isExchangeLine: true
                    )
                    .reportsLiftFrame(line.id, to: lineFrames)
                }
            )
        }
    }

    private func toggle(_ exchange: CaptainExchange, rowID: String) {
        topHold = TranscriptTopHold(token: UUID(), id: rowID)
        if exchange.isOpen(in: openLineIDs) {
            openLineIDs.subtract(exchange.lines.map(\.id))
        } else {
            openLineIDs.formUnion(exchange.lines.map(\.id))
        }
    }

    /// The message a press on a row lands on, and the style it lifts in. What
    /// this chat's Captain sent belongs to the other chat, so it lifts nothing.
    func pressTarget(_ entry: MessageTimelineEntry, at point: CGPoint) -> MessageLiftTarget? {
        guard let exchange = entry.exchange else {
            return entry.message.isPending ? nil : MessageLiftTarget(message: entry.message, style: entry.style)
        }
        guard exchange.isOpen(in: openLineIDs) else { return nil }
        let line = exchange.lines.first { line in
            line.isReceived && lineFrames.frame(for: line.id).map { $0.minY <= point.y && point.y <= $0.maxY } == true
        }
        return line.map { MessageLiftTarget(message: $0.message, style: .assistant) }
    }

    /// Puts a message on screen. One folded into an exchange opens its row
    /// first, and the viewport lands on it once the row has laid it out.
    func land(on messageID: String, animated: Bool, focuses: Bool) {
        lineFrames.stopWaiting()
        guard focuses else {
            reveal = TranscriptReveal(token: UUID(), id: messageID, animated: animated)
            return
        }
        let row = projection.exchangeRow(holding: messageID)
        if row?.exchange?.isOpen(in: openLineIDs) == true, let frame = lineFrames.frame(for: messageID) {
            reveal = TranscriptReveal(token: UUID(), id: messageID, animated: animated, placement: .part(frame))
            return
        }
        openLineIDs.insert(messageID)
        lineFrames.wait(for: messageID) { frame in
            guard projection.exchangeRow(holding: messageID) != nil else { return }
            reveal = TranscriptReveal(token: UUID(), id: messageID, animated: false, placement: .part(frame))
        }
        reveal = TranscriptReveal(token: UUID(), id: messageID, animated: animated && row == nil)
    }

    /// The reveal in the list's terms: the row that holds the message.
    var rowReveal: TranscriptReveal? {
        reveal.map { reveal in
            guard let row = projection.exchangeRow(holding: reveal.id) else { return reveal }
            return TranscriptReveal(token: reveal.token, id: row.id, animated: reveal.animated, placement: reveal.placement)
        }
    }

    func observeVisibleRows(_ rowIDs: [String]) {
        visibleRows.ids = rowIDs
        observeVisibleMessages(projection.messageIDs(inRows: rowIDs))
    }

    /// A row on screen can take in another message without the set of visible
    /// rows changing.
    func observeVisibleExchanges() {
        guard visibleRows.ids.contains(where: { projection.exchangeRow(holding: $0) != nil }) else { return }
        observeVisibleMessages(projection.messageIDs(inRows: visibleRows.ids))
    }
}

/// The rows the viewport last showed. Written while the list settles, so it is
/// not state.
@MainActor
final class TranscriptVisibleRows {
    var ids: [String] = []
}
