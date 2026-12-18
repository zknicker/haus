import AppKit
import HausKit
import HausModels
import NovaClient

/// Adapts a posted message's reactions to the shared Kit pile.
extension ReactionPile {
    convenience init(_ message: ChatMessage, surface: Surface, palette: Palette, previous: MessageDecorations?) {
        let client = surface.client
        let viewer = client.viewerID
        let id = message.id
        let messageKey = ReactionPile.messageKey(id)
        let reactions = message.reactions.flatMap { group in
            let own = group.actors.contains { $0.kind == .human && $0.id == viewer }
            return group.actors.map { actor in
                let author = client.messages?.first {
                    $0.author.id == actor.id && $0.author.kind.rawValue == actor.kind.rawValue
                }?.author
                let avatar = author?.avatar
                let isViewer = actor.kind == .human && actor.id == viewer
                let name = isViewer ? "You" : author?.profileName ?? actor.handle ?? "Someone"
                let key = "\(messageKey)/\(actor.kind.rawValue)/\(actor.id.utf8.count):\(actor.id)/\(group.emoji)"
                return KitReaction(emoji: group.emoji, actorID: actor.id, name: name, own: own, key: key) { [weak surface] in
                    guard let surface else { return nil }
                    return avatar.flatMap { surface.transcript.media.images[$0] } ?? surface.scene.portrait(actor.id)
                }
            }
        }
        self.init(
            messageID: id, end: message.author.person, reactions: reactions, palette: palette,
            previous: previous?.reactions, animateNew: previous != nil, clip: surface.transcript.view,
            motionAllowed: { [weak surface] in
                guard let surface else { return false }
                return surface.motionAllowed || surface.transcript.manualStamps
            },
            animate: { [weak surface] face in surface?.transcript.animate(face) },
            toggle: { [weak surface] emoji in surface?.client.toggleReaction(messageID: id, emoji: emoji) }
        )
    }
}

extension Transcript {
    func animate(_ face: KitSticker) {
        guard !movingStickers.contains(face) else { return }
        movingStickers.append(face)
        if !updating { surface?.updateMotion() }
    }

    func advanceStickers(by delta: CGFloat?) {
        guard !movingStickers.isEmpty else { return }
        for face in movingStickers {
            if let delta { face.advance(by: delta) } else { face.finish() }
        }
        movingStickers.removeAll { !$0.animating }
    }
}
