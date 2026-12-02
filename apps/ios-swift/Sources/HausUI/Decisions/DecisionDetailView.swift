import HausModels
import SwiftUI

/// One Decision, full screen: who asks and where, the question, the evidence
/// and media, the options as large rows, and the composer for an answer in
/// the person's own words, which is also how "ask Tiny" or "not mine" goes.
public struct DecisionDetailView: View {
    private let decision: DecisionPresentation
    private let sentTo: String?
    private let onAnswer: (DecisionAnswer) async -> Bool
    private let onOpenAttachment: (MessageAttachmentPresentation) async throws -> URL
    private let onDismissSent: () -> Void

    @State private var reply = ""
    @State private var interaction = ComposerInteraction()
    @State private var sending: Int?
    @State private var failed = false
    @State private var attachmentPreview: AttachmentPreview?
    @State private var attachmentTiles = AttachmentImageTileRegistry()
    @FocusState private var isReplyFocused: Bool

    /// - Parameter onAnswer: sends the answer; true once the Server took it.
    public init(
        decision: DecisionPresentation,
        sentTo: String?,
        onAnswer: @escaping (DecisionAnswer) async -> Bool,
        onOpenAttachment: @escaping (MessageAttachmentPresentation) async throws -> URL,
        onDismissSent: @escaping () -> Void
    ) {
        self.decision = decision
        self.sentTo = sentTo
        self.onAnswer = onAnswer
        self.onOpenAttachment = onOpenAttachment
        self.onDismissSent = onDismissSent
    }

    public var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                byline
                Text(decision.question)
                    .font(HausFont.font(size: 22, weight: .semibold))
                    .foregroundStyle(HausPlatformColor.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 12)
                Text(decision.evidence)
                    .hausFont(.densePrompt)
                    .foregroundStyle(HausPlatformColor.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 10)
                if !decision.attachments.isEmpty {
                    MessageAttachmentGroup(
                        attachments: decision.attachments,
                        preview: $attachmentPreview,
                        tiles: attachmentTiles,
                        onOpen: onOpenAttachment
                    )
                    .padding(.top, 16)
                }
                DecisionOptionList(
                    options: decision.options,
                    recommendedIndex: decision.recommendedIndex,
                    sending: sending
                ) { index in
                    send(.option(index), sending: index)
                }
                .padding(.top, 20)
                if failed {
                    Text("Not sent. Try again.")
                        .hausFont(.denseListSubtitle)
                        .foregroundStyle(HausPlatformColor.critical)
                        .padding(.top, 10)
                }
            }
            .frame(maxWidth: 560, alignment: .leading)
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(HausPlatformColor.canvas)
        .overlay(alignment: .top) { DecisionSentBanner(sentTo: sentTo, onDismiss: onDismissSent) }
        .attachmentPreview(
            $attachmentPreview,
            images: decision.attachments.filter(\.isImage),
            tiles: attachmentTiles,
            onOpen: onOpenAttachment
        )
        .safeAreaInset(edge: .bottom, spacing: 0) {
            MessageComposerView(
                text: $reply,
                interaction: interaction,
                placeholder: "Answer \(decision.asker.name) in your words",
                isTextFocused: $isReplyFocused,
                allowsAttachments: false
            ) { text, _ in
                await answer(.text(text.trimmingCharacters(in: .whitespacesAndNewlines)))
            }
            .padding(.bottom, 8)
        }
        .inlineNavigationTitle(decision.source, subtitle: nil)
        #if os(iOS)
        .toolbarVisibility(.hidden, for: .tabBar)
        #endif
    }

    private var byline: some View {
        HStack(spacing: 8) {
            DecisionFace(asker: decision.asker, side: 22)
            Text(decision.asker.label)
                .hausFont(.denseChatAuthor)
                .foregroundStyle(HausPlatformColor.ink)
            Text(HausCompactRelativeTime.label(for: decision.createdAt, now: .now))
                .hausFont(.denseMetadata)
                .foregroundStyle(HausPlatformColor.faintInk)
            if let due = decision.due {
                DecisionDueChip(due: due)
            }
        }
    }

    private func send(_ answer: DecisionAnswer, sending index: Int) {
        guard sending == nil else { return }
        sending = index
        Task {
            _ = await self.answer(answer)
            sending = nil
        }
    }

    private func answer(_ answer: DecisionAnswer) async -> Bool {
        failed = false
        let sent = await onAnswer(answer)
        failed = !sent
        return sent
    }
}
