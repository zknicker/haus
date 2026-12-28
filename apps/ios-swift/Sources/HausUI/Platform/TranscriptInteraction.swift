import Foundation

enum TranscriptAppendBehavior: Equatable {
    /// Show the newest item immediately — a send the reader just made.
    case snapToNewest
    /// Ease the newest item in — the reader's own send.
    case animateToNewest
    /// Ease the reader's own send up to the top of the viewport and hold it
    /// there, with the room below it for the reply (`TranscriptSendLanding`).
    case landAtTop
    /// Ease the newest item in, but when it is taller than the viewport bring
    /// its top into view and hold it there as it grows — someone else's reply
    /// while the reader is at the tail, read from its beginning.
    case followNewest
    /// Leave the viewport where it is — the reader has scrolled away.
    case stay
}

/// Keeps a row's top where it is through the update that resizes it, for a row
/// the reader opens or closes. The list grows upward otherwise, which carries
/// the control they tapped away from the finger.
struct TranscriptTopHold: Equatable {
    let token: UUID
    let id: String
}

/// A one-shot request to bring an item into view, keyed by token so the same
/// item can be revealed twice.
struct TranscriptReveal: Equatable {
    let token: UUID
    let id: String
    let animated: Bool
    var placement: TranscriptRevealPlacement = .center
}

enum TranscriptRevealPlacement: Equatable {
    /// Centers the item, or rests on the newest edge for the newest item.
    case center
    /// Centers one part of the item, given in `TranscriptRowSpace`, or reads
    /// it from its top when it is taller than the viewport.
    case part(CGRect)
    /// the item's top already reads from the opening position, otherwise
    /// brings its top just under the top clearance with the item before it
    /// peeking.
    case landing
}

