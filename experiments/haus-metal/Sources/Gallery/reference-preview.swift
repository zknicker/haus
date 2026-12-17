import AppKit

extension Command {
    var isReference: Bool { action == .peek && semanticRole == .row }
}

extension GalleryView {
    func preview(_ control: Command?) {
        referenceDelay?.invalidate()
        referenceDelay = nil
        let value: Int32
        if control?.isSticker == true { value = -1 }
        else if let control, control.action == .peek, !control.isReference || scene.state.selection == 0 {
            value = control.value
        } else { value = 0 }
        if scene.state.preview != value { scene.send(.preview, value) }
    }

    func hoverReference() {
        preview(nil)
        guard scene.state.selection == 0 else { return }
        // Match CursorHoverCard's 400 ms mouse intent. Keyboard focus is immediate.
        referenceDelay = Timer.scheduledTimer(
            timeInterval: 0.4, target: self, selector: #selector(showReference), userInfo: nil, repeats: false)
    }

    @objc private func showReference() {
        let row = scene.controls.first { $0.isReference && $0.id == scene.hover }
        preview(row)
    }

    func toggleReference(_ item: Command) -> Bool {
        guard item.action == .peek, item.semanticRole != .gridCell,
            let row = scene.controls.first(where: { $0.isReference && $0.value == item.value })
        else { return false }
        focus(row)
        scene.send(item)
        return true
    }

    func dismissReference() -> Bool {
        if let row = scene.controls.first(where: { $0.isReference && $0.selected != 0 }) {
            return toggleReference(row)
        }
        guard referenceDelay != nil || (scene.state.preview != 0 && scene.controls.contains(where: \.isReference))
        else { return false }
        preview(nil)
        return true
    }
}
