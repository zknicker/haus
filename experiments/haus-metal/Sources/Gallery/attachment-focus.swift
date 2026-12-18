import AppKit

extension GalleryView {
    func removeAttachment(_ item: Command) -> Bool {
        guard item.action == .remove, scene.story == .story14_attachments else { return false }
        let buttons = scene.controls.filter { $0.action == .remove }
        let index = buttons.firstIndex { $0.value == item.value } ?? 0
        scene.send(item)
        let remaining = scene.controls.filter { $0.action == .remove }
        if remaining.isEmpty {
            focus(scene.controls.first { $0.action == .reset })
            announce("No attachments left.")
        } else {
            focus(remaining[min(index, remaining.count - 1)])
            announce(remaining.count == 1 ? "1 attachment left." : "\(remaining.count) attachments left.")
        }
        return true
    }
}
