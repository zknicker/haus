import CoreGraphics

/// Where the keyboard's top edge is, from UIKit's keyboard layout guide and the frame the last
/// keyboard notification announced, both in the reader's space. `hidden` is where the guide
/// rests with no keyboard. The announcement wins, because the guide is early or wrong without a
/// finger on it: UIKit moves it to the keyboard's next place before announcing the travel there,
/// and one that stopped tracking reads as no keyboard. Only a finger dragging the keyboard down
/// moves it with no announcement; the guide then leads until the finger lifts, and the keyboard
/// stands where it was left until the release announces where it settles.
struct KeyboardGuideTracking: Equatable {
    private var dragged: CGFloat?
    private var hasSeenNoKeyboard = false

    mutating func keyboardTop(
        guide: CGFloat,
        announced: CGFloat?,
        hidden: CGFloat,
        isDragging: @autoclosure () -> Bool = false
    ) -> CGFloat {
        guard let announced else {
            if guide >= hidden - 0.5 { hasSeenNoKeyboard = true }
            return hasSeenNoKeyboard ? hidden : guide
        }
        guard announced < hidden - 0.5, dragged != nil || guide > announced + 0.5 else { return announced }
        if isDragging() { dragged = guide > announced + 0.5 ? guide : nil }
        return dragged ?? announced
    }

    /// A keyboard notification says where the keyboard is going, which ends any drag.
    mutating func announce() {
        dragged = nil
        hasSeenNoKeyboard = false
    }
}

/// The keyboard frame a keyboard notification announced, in screen space, and the bounds of the
/// screen it was announced on. A rotation or a fold changes those bounds, and the frame then
/// describes a keyboard on a screen that is no longer there.
struct KeyboardAnnouncedFrame: Equatable {
    let frame: CGRect
    let screenBounds: CGRect

    func frame(onScreen bounds: CGRect) -> CGRect? {
        bounds == screenBounds ? frame : nil
    }
}
