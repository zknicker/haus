import HausModels
import SwiftUI
#if os(iOS)
import UIKit
#endif

extension View {
    /// Lifts a long-pressed transcript message over the dimmed screen, with
    /// its reaction bar above and its menu below. A nil handler leaves its
    /// action out, and without reactions the menu still says who reacted.
    func messageLift(
        _ target: Binding<MessageLiftTarget?>,
        board: ReactionStickerBoard?,
        allowsReactions: Bool = true,
        onReply: ((MessagePresentation) -> Void)? = nil,
        onViewTurnDetails: ((MessagePresentation) -> Void)? = nil
    ) -> some View {
        #if os(iOS)
        modifier(MessageLiftPresenter(
            target: target,
            board: board,
            allowsReactions: allowsReactions,
            onReply: onReply,
            onViewTurnDetails: onViewTurnDetails
        ))
        #else
        self
        #endif
    }
}

extension Binding {
    /// Writes the value with no system transition, so the lift draws its own.
    func setWithoutAnimation(_ value: Value) {
        var transaction = Transaction()
        transaction.disablesAnimations = true
        withTransaction(transaction) { wrappedValue = value }
    }
}

#if os(iOS)

/// Presents the lift above everything the screen draws, and runs what was
/// chosen once it has gone, so a push or the composer's focus never races it.
private struct MessageLiftPresenter: ViewModifier {
    @Binding var target: MessageLiftTarget?
    let board: ReactionStickerBoard?
    let allowsReactions: Bool
    let onReply: ((MessagePresentation) -> Void)?
    let onViewTurnDetails: ((MessagePresentation) -> Void)?
    @State private var afterDismiss: (() -> Void)?
    @Environment(\.colorScheme) private var colorScheme

    func body(content: Content) -> some View {
        content
            .sensoryFeedback(.impact(weight: .medium), trigger: target?.id) { _, new in new != nil }
            .fullScreenCover(item: $target, onDismiss: {
                afterDismiss?()
                afterDismiss = nil
            }) { lifted in
                MessageLiftScreen(
                    target: lifted,
                    board: board,
                    allowsReactions: allowsReactions,
                    groups: MessageActionMenu.groups(
                        for: lifted.message,
                        canReplyInline: onReply != nil,
                        canViewTurnDetails: onViewTurnDetails != nil
                    ),
                    onAction: { action in perform(action, on: lifted.message) },
                    onClose: { $target.setWithoutAnimation(nil) }
                )
                .presentationBackground(.clear)
                .environment(\.colorScheme, colorScheme)
            }
    }

    private func perform(_ action: MessageAction, on message: MessagePresentation) {
        switch action {
        case .reply: afterDismiss = { onReply?(message) }
        case .viewTurnDetails: afterDismiss = { onViewTurnDetails?(message) }
        case .copyText: UIPasteboard.general.string = message.prose
        case .selectText: break
        }
    }
}

/// The cover's content: the lift itself, and the sheets it opens — the full
/// emoji picker, who reacted, and the message's words to select.
private struct MessageLiftScreen: View {
    let target: MessageLiftTarget
    let board: ReactionStickerBoard?
    let allowsReactions: Bool
    let groups: [[MessageAction]]
    let onAction: (MessageAction) -> Void
    let onClose: () -> Void

    @State private var isShown = false
    @State private var sheet: Sheet?
    @State private var pendingReaction: (emoji: String, remove: Bool)?

    private enum Sheet: String, Identifiable {
        case picker, reactors, selectText
        var id: String { rawValue }
    }

    var body: some View {
        let entries = board?.pile(messageID: target.id, reactions: target.message.reactions).all ?? []
        MessageLiftView(
            target: target,
            reactions: bar(own: Set(entries.filter(\.reactor.isViewer).map(\.emoji))),
            groups: groups,
            summary: MessageActionMenu.reactorSummary(entries),
            isShown: isShown && sheet == nil,
            onAction: choose,
            onReactors: { open(.reactors) },
            onDismiss: { close() }
        )
        .onAppear {
            withAnimation(.spring(response: 0.32, dampingFraction: 0.82)) { isShown = true }
        }
        .sheet(item: $sheet, onDismiss: { close() }) { sheet in
            switch sheet {
            case .picker:
                EmojiPickerView(
                    catalog: .shared,
                    frequent: FrequentEmoji().ordered(),
                    onPick: { emoji in
                        pendingReaction = (emoji, false)
                        self.sheet = nil
                    },
                    onBack: { self.sheet = nil }
                )
                .presentationDetents([.fraction(0.75), .large])
            case .reactors:
                NavigationStack {
                    MessageReactorsList(
                        rows: MessageActionMenu.reactorRows(entries),
                        canRemove: allowsReactions
                    ) { emoji in
                        pendingReaction = (emoji, true)
                        self.sheet = nil
                    }
                }
                .presentationDetents([.medium, .large])
            case .selectText:
                SelectableMessageText(text: target.message.prose) { self.sheet = nil }
                    .presentationDetents([.medium, .large])
            }
        }
    }

    private func bar(own: Set<String>) -> MessageLiftReactions? {
        guard board != nil, allowsReactions else { return nil }
        return MessageLiftReactions(
            quick: MessageActionMenu.quickTiles(frequent: FrequentEmoji().ordered()),
            own: own,
            onReact: { react($0, remove: $1) },
            onMore: { open(.picker) }
        )
    }

    private func choose(_ action: MessageAction) {
        onAction(action)
        if action == .selectText { open(.selectText) } else { close() }
    }

    private func open(_ next: Sheet) {
        withAnimation(.snappy(duration: 0.2)) { sheet = next }
    }

    private func react(_ emoji: String, remove: Bool) {
        pendingReaction = (emoji, remove)
        close()
    }

    /// The lift settles back, then the cover goes; a chosen reaction is sent
    /// then, its stamp landing once the transcript is in view again.
    private func close() {
        withAnimation(.snappy(duration: 0.22)) { isShown = false } completion: {
            if let pendingReaction, let board, let emoji = ReactionEmoji.normalized(pendingReaction.emoji) {
                if !pendingReaction.remove { FrequentEmoji().record(emoji) }
                board.toggle(messageID: target.id, emoji: emoji, remove: pendingReaction.remove, stampDelay: 0.15)
            }
            pendingReaction = nil
            onClose()
        }
    }
}
#endif
