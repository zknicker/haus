import SwiftUI
#if os(iOS)
import UIKit
#endif

/// What VoiceOver offers on one transcript message: the lifted message's
/// actions as rotor actions, because a long press on a hosted table row is a
/// UIKit gesture VoiceOver cannot reach. React lifts the message itself,
/// which is where reactions live; Select Text has no rotor form, since
/// VoiceOver already reads the words.
struct MessageRowAccessibilityActions {
    var onReact: (() -> Void)?
    var actions: [MessageAction] = []
    var perform: (MessageAction) -> Void = { _ in }

    static var none: Self { Self() }

    /// The same rows the lift shows, so the two cannot drift apart.
    static func forMessage(
        _ message: MessagePresentation,
        canReplyInline: Bool,
        onReact: (() -> Void)?,
        onReply: @escaping () -> Void,
        onViewTurnDetails: (() -> Void)? = nil
    ) -> Self {
        guard !message.isPending else { return .none }
        return MessageRowAccessibilityActions(
            onReact: onReact,
            actions: MessageActionMenu.groups(
                for: message,
                canReplyInline: canReplyInline,
                canViewTurnDetails: onViewTurnDetails != nil
            ).flatMap(\.self).filter { $0 != .selectText },
            perform: { action in
                switch action {
                case .reply: onReply()
                case .copyText: MessageClipboard.copy(message)
                case .selectText: break
                case .viewTurnDetails: onViewTurnDetails?()
                }
            }
        )
    }
}

enum MessageClipboard {
    static func copy(_ message: MessagePresentation) {
        #if os(iOS)
        UIPasteboard.general.string = message.prose
        #endif
    }
}

extension View {
    /// Reads a message's identity block as one element — the fire it answers,
    /// author, time, then what it says — carrying the lift's actions.
    func messageRowAccessibility(
        _ message: MessagePresentation,
        actions: MessageRowAccessibilityActions
    ) -> some View {
        accessibilityElement(children: .ignore)
            .accessibilityLabel(MessageRowAccessibilityLabel.label(for: message))
            .accessibilityActions {
                if message.canAddAndSend {
                    Button("Add and send") { FailedSendRoutes.addAndSend?(message.id) }
                }
                if message.isSendFailed {
                    Button("Try Again") { FailedSendRoutes.retry?(message.id) }
                    Button("Delete Message") { FailedSendRoutes.delete?(message.id) }
                }
                if let onReact = actions.onReact {
                    Button("React", action: onReact)
                }
                ForEach(actions.actions) { action in
                    Button(action.title) { actions.perform(action) }
                }
            }
    }
}

enum MessageRowAccessibilityLabel {
    /// Only a failed send is announced; one in flight reads like the durable
    /// row it becomes.
    private static func pendingState(_ message: MessagePresentation) -> String? {
        guard message.isSendFailed else { return nil }
        return message.sendRefusal.map { "Not sent. \($0)" } ?? "Not sent"
    }

    static func label(for message: MessagePresentation, now: Date = .now) -> String {
        let day = TranscriptDayLabel.title(for: message.createdAt, now: now)
        let time = message.createdAt.formatted(date: .omitted, time: .shortened)
        let body = message.richBlocks
            .map { block -> String in
                if case .code(_, let text) = block { return text }
                return RichMessageAttributedText.accessibilityLabel(for: block.segments)
            }
            .filter { !$0.isEmpty }
            .joined(separator: "\n")
        let when = day == "Today" ? time : "\(day), \(time)"
        // The cause footnote draws under the bubble but reads first, as why the message exists.
        return [message.cause?.accessibilityLabel, message.author.name, when, body, pendingState(message)]
            .compactMap { $0?.isEmpty == false ? $0 : nil }
            .joined(separator: ", ")
    }
}
