import SwiftUI

/// The Task chat's explicit jumps, as every chat has them: up to the first
/// unread message, and down to the latest, at the trailing edge, and away
/// while the reader types (`ComposerOverhang`).
extension TaskChatView {
    var jumps: TranscriptJumps {
        TranscriptJumps(isNearNewest: isNearNewest, hasNewer: history.hasNewer, unread: unreadJump)
    }

    var jumpStack: some View {
        VStack(spacing: 10) {
            if composerOverhang?.isTyping != true {
                jumpButtons(jumps)
            }
        }
        .padding(.trailing, 16)
        .padding(.bottom, 10 + (composerOverhang?.height ?? 0))
        .safeAreaPadding(.bottom)
    }

    @ViewBuilder
    private func jumpButtons(_ jumps: TranscriptJumps) -> some View {
            if jumps.showsUnread, let id = unreadJump.messageID {
                TranscriptJumpButton(label: "Jump to first unread message", direction: .up) {
                    unreadJump = unreadJump.spent()
                    revealMessage(id)
                }
                .transition(.scale(scale: 0.6).combined(with: .opacity))
            }
            if jumps.showsLatest {
                TranscriptJumpButton(label: "Scroll to latest message") {
                    Task {
                        let id = history.hasNewer ? await history.loadLatest() : projection.messageIDs.last
                        if let id {
                            reveal = TranscriptReveal(token: UUID(), id: id, animated: !history.hasNewer)
                        }
                    }
                }
                .transition(.move(edge: .bottom).combined(with: .opacity))
            }
    }

    /// Reveals a message and lights it; one outside the loaded page is read
    /// in around it first.
    private func revealMessage(_ id: String) {
        Task {
            let isLoaded = projection.messageIDs.contains(id)
            if !isLoaded {
                guard await history.loadAround(id) else { return }
            }
            reveal = TranscriptReveal(token: UUID(), id: id, animated: isLoaded)
            highlightedMessageID = id
        }
    }
}
