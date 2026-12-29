import SwiftUI

/// How the Task chat clears the keyboard: as a Chat does (`ChatScreenView.composer`), so the
/// reply field rides the keyboard's own edge and an open attachment portal holds it still.
extension TaskChatView {
    func liveBottomInset(screen: CGFloat) -> CGFloat {
        ChatComposerInset.bottom(keyboard: keyboard?.inset, screen: screen)
    }

    /// The composer already rests above the screen's own bottom inset.
    func keyboardClearance(above screen: CGFloat) -> CGFloat {
        composerInteraction.portalFreeze.bottomInset(live: liveBottomInset(screen: screen)) - screen
    }
}
