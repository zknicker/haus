import SwiftUI
import UIKit

/// Sits in a tab root and reports when its stack has slid the leaving screen
/// away. The stack writes its path as a Back starts, or as an edge swipe
/// commits, while that screen is still on its way out; the tab's bar waits
/// for this so the screen never passes under the bar. It settles the frame
/// no more than the leaving screen's empty margin is left on the display,
/// rather than waiting out the spring's last points, or when the transition
/// ends; a stack with no transition running settles at once.
struct StackPopSettler: UIViewControllerRepresentable {
    let isSettling: Bool
    let settle: () -> Void

    func makeUIViewController(context: Context) -> Controller {
        Controller()
    }

    func updateUIViewController(_ controller: Controller, context: Context) {
        controller.settle = settle
        if isSettling { controller.waitForTransition() }
    }

    final class Controller: UIViewController {
        var settle: () -> Void = {}
        private var isWaiting = false
        private var frames: CADisplayLink?
        private weak var leaving: UIView?
        private weak var container: UIView?

        /// Looks once the update has committed: a pop the router starts
        /// reaches the stack in the same update that asks this to wait.
        func waitForTransition() {
            guard !isWaiting else { return }
            isWaiting = true
            Task { @MainActor in follow(navigationController?.transitionCoordinator) }
        }

        private func follow(_ coordinator: UIViewControllerTransitionCoordinator?) {
            guard let coordinator else { return finish() }
            leaving = coordinator.view(forKey: .from)
            container = coordinator.containerView
            if leaving != nil {
                let link = CADisplayLink(target: self, selector: #selector(frameDrawn))
                link.add(to: .main, forMode: .common)
                frames = link
            }
            coordinator.animate(alongsideTransition: nil) { _ in self.finish() }
        }

        @objc private func frameDrawn() {
            guard let leaving, let container else { return }
            let screen = leaving.layer.presentation() ?? leaving.layer
            let display = container.layer.presentation() ?? container.layer
            let showing = screen.convert(screen.bounds, to: display).intersection(display.bounds)
            let margin = max(leaving.layoutMargins.left, leaving.layoutMargins.right)
            if showing.isNull || showing.width <= margin { finish() }
        }

        private func finish() {
            frames?.invalidate()
            frames = nil
            guard isWaiting else { return }
            isWaiting = false
            settle()
        }
    }
}
