import AppKit

@MainActor final class GalleryTooltip {
    enum Input { case pointer, keyboard }
    private var owner: String?
    private var shown: String?
    private var pending: Task<Void, Never>?
    private(set) var surface: KitAnchoredTooltip?

    func show(_ control: Command?, in view: GalleryView, input: Input) {
        guard let control,
            control.isPortrait || (control.bounds.width <= 44 && [.button, .popup, .link, .check].contains(control.semanticRole)
                || (control.semanticRole == .toggle && control.bounds.width == control.bounds.height)),
            view.activeMenu == nil
        else {
            if input == .pointer { scheduleDismiss(in: view) } else { dismiss() }
            return
        }
        guard owner != control.id else { return }
        pending?.cancel()
        if surface != nil, shown == control.id {
            owner = control.id
            pending = nil
            return
        }
        owner = control.id
        let delay = input == .keyboard || control.isSticker || control.isPortrait || surface != nil ? 0 : 200
        if delay == 0 {
            present(control, in: view)
        } else {
            let id = control.id
            pending = Task { [weak self, weak view] in
                try? await Task.sleep(for: .milliseconds(delay))
                guard !Task.isCancelled, let view, let self, self.owner == id, view.activeMenu == nil,
                    let live = view.scene.controls.first(where: { $0.id == id })
                else { return }
                self.present(live, in: view)
            }
        }
    }

    private func present(_ control: Command, in view: GalleryView) {
        shown = control.id
        let sticker = control.isSticker && control.action == .react
        let peer = control.control_key == -1
        let portrait = sticker ? NSImage(named: peer ? "tiny" : "owner") : nil
        let title = sticker ? (peer ? "Tiny" : "You") : control.title
        let replacement = KitAnchoredTooltip(title, palette: Palette(view.scene), portrait: portrait)
        replacement.place(at: control.bounds.offsetBy(dx: 0, dy: sticker ? -6 : 0), inside: view.bounds)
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
        shown = nil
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
