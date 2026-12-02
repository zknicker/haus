import SwiftUI

/// One Decision, full screen: who asks and where, the question, the evidence
/// and media, the options as large rows, and the composer for an answer in
/// the person's own words. Skip sits in the toolbar and asks why.
struct DecisionDetailView: View {
    let decision: DecisionPresentation
    let face: Image?
    let onAnswer: () -> Void
    let onSkip: () -> Void

    @State private var reply = ""
    @State private var interaction = ComposerInteraction()
    @FocusState private var isReplyFocused: Bool

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                byline
                Text(decision.question)
                    .font(HausFont.font(size: 22, weight: .semibold))
                    .foregroundStyle(HausPlatformColor.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 12)
                evidence.padding(.top, 14)
                if let media = decision.media {
                    DecisionMediaView(media: media).padding(.top, 16)
                }
                DecisionOptionList(options: decision.options) { _ in onAnswer() }
                    .padding(.top, 20)
            }
            .frame(maxWidth: 560, alignment: .leading)
            .padding(.horizontal, 20)
            .padding(.vertical, 12)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(HausPlatformColor.canvas)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            MessageComposerView(
                text: $reply,
                interaction: interaction,
                placeholder: "Answer \(decision.author.captainName) in your words",
                isTextFocused: $isReplyFocused,
                allowsAttachments: false
            ) { _, _ in
                onAnswer()
                return true
            }
            .padding(.bottom, 8)
        }
        .inlineNavigationTitle(decision.source, subtitle: nil)
        #if os(iOS)
        .toolbarVisibility(.hidden, for: .tabBar)
        #endif
        .toolbar {
            ToolbarItem(placement: .primaryAction) {
                Button("Skip", action: onSkip)
            }
        }
    }

    private var byline: some View {
        HStack(spacing: 8) {
            DecisionFace(author: decision.author, face: face, side: 22)
            Text(decision.author.label)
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

    private var evidence: some View {
        VStack(alignment: .leading, spacing: 6) {
            ForEach(decision.evidence, id: \.self) { line in
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Circle()
                        .fill(HausPlatformColor.faintInk)
                        .frame(width: 4, height: 4)
                        .alignmentGuide(.firstTextBaseline) { $0[VerticalAlignment.center] + 4 }
                    Text(line)
                        .hausFont(.denseChatBody)
                        .foregroundStyle(HausPlatformColor.ink)
                }
            }
        }
    }
}
