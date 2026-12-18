import AppKit

extension GalleryView {
    func alignCopyButton() {
        guard scene.story == .story40_button, let item = scene.controls.first(where: { $0.action == .copy }) else {
            copyButton.clear()
            copyButton.removeFromSuperview()
            return
        }
        copyButton.place(in: self, at: item.bounds, palette: Palette(scene))
        copyButton.motionAllowed = { [weak self] in self?.motionAllowed == true }
        copyButton.changed = { [weak self] in self?.scheduleFrame() }
    }
}
