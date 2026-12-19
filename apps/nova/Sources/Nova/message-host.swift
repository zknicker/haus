import AppKit
import HausKit

extension Surface: KitMessageHost {
    var messageScroll: KitMessageScrollView { transcript.scroll }
    var messageScope: String? { client.chatID }
    var messageLight: Int32 { scene.light }

    func messageID(at point: CGPoint) -> String? { transcript.row(at: point)?.message.id }

    func messageTarget(_ id: String) -> KitMessageTarget? {
        guard commands.isHidden, viewer.isHidden,
            let row = transcript.rows.first(where: { $0.message.id == id }),
            let message = row.message.posted else { return nil }
        let own = message.reactions.filter { group in
            group.actors.contains { $0.kind == .human && $0.id == client.viewerID }
        }
        return KitMessageTarget(box: row.box, fullBounds: row.fullBounds, text: message.content,
            reactions: Set(own.map(\.emoji)), writable: client.selected?.isReadOnly != true,
            viewTurn: turnAction(for: message))
    }

    func scheduleCopyMotion() { updateMotion() }
    func messageMenuChanged() { viewportChanged() }

    func restoreMessageFocus(_ control: NSUserInterfaceItemIdentifier?) {
        if let control, let replacement = transcript.control(control) {
            window?.makeFirstResponder(replacement)
        } else if !transcript.view.isHiddenOrHasHiddenAncestor {
            window?.makeFirstResponder(transcript.view)
        } else { focusComposer() }
    }

    func reply(to id: String) {
        client.beginReply(to: id)
        focusComposer()
    }

    func react(to id: String, emoji: String) {
        client.toggleReaction(messageID: id, emoji: emoji)
    }
}
