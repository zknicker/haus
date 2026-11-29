import CoreGraphics

/// Where the keyboard's top edge is, from UIKit's keyboard layout guide and the frame the last
/// keyboard notification announced, both in the reader's space. `hidden` is where the guide
/// rests with no keyboard. While both see a keyboard the guide wins, since it alone follows a
/// finger dragging the keyboard down. A guide that left the announced keyboard for the screen
/// bottom is a drag, and it keeps winning at the bottom until the release announces where the
/// keyboard settles. Otherwise the announcement wins: a guide that stopped tracking reads as no
/// keyboard, and one that missed a fall still reads as one.
struct KeyboardGuideTracking: Equatable {
    private(set) var followsDrag = false

    mutating func keyboardTop(guide: CGFloat, announced: CGFloat?, hidden: CGFloat) -> CGFloat {
        guard let announced, announced < hidden - 0.5 else {
            followsDrag = false
            return announced ?? guide
        }
        guard guide >= hidden - 0.5 else {
            followsDrag = guide > announced + 0.5
            return guide
        }
        return followsDrag ? guide : announced
    }

    /// A keyboard notification says where the keyboard is going, which ends any drag.
    mutating func announce() {
        followsDrag = false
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
