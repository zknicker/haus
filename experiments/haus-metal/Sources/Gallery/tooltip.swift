import AppKit

@MainActor final class GalleryTooltip {
    enum Input { case pointer, keyboard }
    private var owner: String?
    private var pending: Task<Void, Never>?
    private(set) var surface: KitAnchoredTooltip?

    func show(_ control: Command?, in view: GalleryView, input: Input) {
        guard let control,
            control.isPortrait || (control.bounds.width <= 44 && [.button, .popup, .link, .check].contains(control.semanticRole)),
            view.activeMenu == nil
        else {
            if input == .pointer { scheduleDismiss(in: view) } else { dismiss() }
            return
        }
        guard owner != control.id else { return }
        pending?.cancel()
        owner = control.id
        let delay = input == .keyboard || control.isPortrait || surface != nil ? 0 : 200
        if delay == 0 {
            present(control, in: view)
        } else {
            pending = Task { [weak self, weak view] in
                try? await Task.sleep(for: .milliseconds(delay))
                guard !Task.isCancelled, let view else { return }
                self?.present(control, in: view)
            }
        }
    }

    private func present(_ control: Command, in view: GalleryView) {
        let replacement = KitAnchoredTooltip(control.title, palette: Palette(view.scene))
        replacement.place(at: control.bounds, inside: view.bounds)
        let animate = view.scene.motionEnabled
        let previous = surface
        surface = replacement
        view.addSubview(replacement, positioned: .above, relativeTo: nil)
        previous?.removeFromSuperview()
        KitOverlayMotion.enter(
            replacement, from: replacement.placementAnchor, scale: 0.9,
            verticalOffset: replacement.appearsBelow ? -4 : 4, animated: animate)
    }

    private func scheduleDismiss(in view: GalleryView) {
        guard owner != nil else { return }
        owner = nil
        pending?.cancel()
        pending = Task { [weak self, weak view] in
            try? await Task.sleep(for: .milliseconds(120))
            guard !Task.isCancelled, let view else { return }
            self?.dismiss(animated: view.scene.motionEnabled)
        }
    }

    @discardableResult func dismiss(animated: Bool = false) -> Bool {
        pending?.cancel()
        pending = nil
        owner = nil
        guard let previous = surface else { return false }
        surface = nil
        KitOverlayMotion.exit(
            previous, toward: previous.placementAnchor,
            animated: animated)
        return true
    }
}

extension GalleryView {
    func showTooltip(for item: Command?, input: GalleryTooltip.Input) {
        tooltip.show(item, in: self, input: input)
    }

    @discardableResult func hideTooltip() -> Bool { tooltip.dismiss() }
}
