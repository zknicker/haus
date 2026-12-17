import AppKit

extension GalleryView {
    func beginPress(_ item: Command, key: UInt16) {
        keyPress = (item.id, key)
        scene.pressed = item.id
        refreshFocus()
    }

    func cancelPress() {
        guard keyPress != nil else { return }
        keyPress = nil
        scene.pressed = nil
        refreshFocus()
    }

    override func keyUp(with event: NSEvent) {
        guard let press = keyPress, press.key == event.keyCode else {
            super.keyUp(with: event)
            return
        }
        cancelPress()
        guard let item = scene.focused, press.id == item.id else { return }
        activate(item)
    }
}
