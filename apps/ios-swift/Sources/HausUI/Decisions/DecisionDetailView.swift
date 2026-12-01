import SwiftUI

/// One decision in full: what the person originally asked, quoted small; the
/// question; who asks and when; the evidence and media; the numbered options;
/// and the composer for an answer in the person's own words.
struct DecisionDetailView: View {
    let decision: DecisionPresentation
    let face: Image?
    let onAnswer: (String) -> Void

    @State private var reply = ""
    @State private var interaction = ComposerInteraction()
    @FocusState private var isReplyFocused: Bool

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                DecisionAskQuote(text: decision.originalAsk)
                Text(decision.question)
                    .hausFont(.densePageTitle)
                    .foregroundStyle(HausPlatformColor.ink)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.top, 14)
                byline.padding(.top, 8)
                evidence.padding(.top, 16)
                if let media = decision.media {
                    DecisionMediaView(media: media).padding(.top, 16)
                }
                DecisionOptionList(options: decision.options, onChoose: onAnswer)
                    .padding(.top, 20)
            }
            .frame(maxWidth: 560, alignment: .leading)
            .padding(.horizontal, 24)
            .padding(.vertical, 20)
            .frame(maxWidth: .infinity)
        }
        .scrollDismissesKeyboard(.interactively)
        .background(HausPlatformColor.canvas)
        .safeAreaInset(edge: .bottom, spacing: 0) {
            MessageComposerView(
                text: $reply,
                interaction: interaction,
                placeholder: "Reply to \(decision.author.captainName)",
                isTextFocused: $isReplyFocused,
                allowsAttachments: true
            ) { text, _ in
                onAnswer(text)
                return true
            }
            .padding(.bottom, 8)
        }
        .inlineNavigationTitle(decision.author.label, subtitle: nil)
    }

    private var byline: some View {
        HStack(spacing: 8) {
            DecisionFace(author: decision.author, face: face, side: HausDensity.headerAvatar)
            Text(decision.author.label)
                .hausFont(.denseChatAuthor)
                .foregroundStyle(HausPlatformColor.ink)
            Text(HausCompactRelativeTime.label(for: decision.createdAt, now: .now))
                .hausFont(.denseMetadata)
                .foregroundStyle(HausPlatformColor.faintInk)
            DecisionPriorityGlyph(priority: decision.priority)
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

/// The person's original ask, as a reply quote: a hairline bar and muted text.
struct DecisionAskQuote: View {
    let text: String

    var body: some View {
        HStack(spacing: 8) {
            RoundedRectangle(cornerRadius: 1)
                .fill(HausPlatformColor.strongFill)
                .frame(width: 2)
            Text("\(Text("You asked ").font(HausFont.font(size: 12.5, weight: .medium)))\(text)")
                .hausFont(.denseQuote)
        }
        .foregroundStyle(HausPlatformColor.mutedInk)
        .lineLimit(2)
        .fixedSize(horizontal: false, vertical: true)
    }
}
