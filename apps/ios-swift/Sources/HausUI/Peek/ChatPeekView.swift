import SwiftUI

/// A row's long-press peek (ChatGPT's): the chat it opens, read-only, its
/// latest messages pinned to the foot in the shapes that chat draws them,
/// older ones running off the top. Blank until the page is held; tapping it
/// opens the chat.
struct ChatPeekView: View {
    let target: HomeRowTarget
    let source: ChatPeekSource?

    var body: some View {
        let transcript = source?.transcript(target)
        HausPlatformColor.canvas.overlay(alignment: .bottom) {
            if let messages = transcript?.messages, let style = transcript?.style {
                let shown = Array(messages.filter { !$0.prose.isEmpty }.suffix(Self.depth))
                if shown.isEmpty {
                    Text("No messages yet")
                        .hausFont(.chrome)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                } else {
                    VStack(alignment: .leading, spacing: 6) {
                        ForEach(shown) { ChatPeekRow(message: $0, style: style) }
                    }
                    .padding(Self.inset)
                    .fixedSize(horizontal: false, vertical: true)
                }
            }
        }
        .clipped()
        .task(id: target) {
            if transcript?.messages == nil { await source?.load(target) }
        }
    }

    /// Enough messages to fill the peek; older ones would only be clipped.
    static let depth = 8
    static let inset: CGFloat = 14
}

private struct ChatPeekRow: View {
    let message: MessagePresentation
    let style: TranscriptStyle

    var body: some View {
        switch MessageRowLayout(style: style, message: message) {
        case .agentBubble:
            TranscriptBubbleColumn(edge: .leading) {
                MessageBubble(blocks: message.richBlocks, tone: .agent)
            }
        case .personBubble(let tone):
            TranscriptBubbleColumn(edge: .trailing) {
                MessageBubble(blocks: message.richBlocks, tone: tone)
            }
        case .prose:
            RichMessageContentView(blocks: message.richBlocks)
                .environment(\.richMessageLineHeight, .assistantProse)
                .frame(maxWidth: .infinity, alignment: .leading)
                .padding(.vertical, 4)
        }
    }
}
