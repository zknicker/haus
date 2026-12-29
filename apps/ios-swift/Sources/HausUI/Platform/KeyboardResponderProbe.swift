#if canImport(UIKit)
import UIKit

/// Whether anything is editing — the one condition under which a keyboard frame belongs to a screen.
@MainActor
enum KeyboardResponderProbe {
    private static weak var found: UIResponder?

    static func current() -> UIResponder? {
        found = nil
        UIApplication.shared.sendAction(#selector(UIResponder.hausReportFirstResponder), to: nil, from: nil, for: nil)
        return found
    }

    static func record(_ responder: UIResponder) { found = responder }
}

extension UIView {
    /// Whether a finger is dragging a scroll view that takes the keyboard down with it. The drag
    /// has ended by the time UIKit moves the guide to where a release settles, though
    /// `isTracking` still answers yes.
    var hasFingerOnKeyboardDismissingScroll: Bool {
        if let scroll = self as? UIScrollView, [.began, .changed].contains(scroll.panGestureRecognizer.state) {
            switch scroll.keyboardDismissMode {
            case .interactive, .interactiveWithAccessory: return true
            default: break
            }
        }
        return subviews.contains(where: \.hasFingerOnKeyboardDismissingScroll)
    }
}

extension UIResponder {
    @objc fileprivate func hausReportFirstResponder() { KeyboardResponderProbe.record(self) }
}

#endif
