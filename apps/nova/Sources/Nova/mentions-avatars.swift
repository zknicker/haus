import AppKit
import HausKit
import HausModels

struct ComposerMentionIdentity {
    let id: String
    let name: String
    let kind: MentionOptionKind?
    var captain: Bool { kind == .agent }
    var agentID: String? {
        captain ? String(id.dropFirst("agent://".count)).removingPercentEncoding : nil
    }

    init(id: String, name: String) {
        self.id = id
        let scheme = id.components(separatedBy: "://").first ?? ""
        let kind = MentionOptionKind(rawValue: scheme)
        self.kind = kind
        let trigger = ComposerMentionTrigger(kind: kind)?.rawValue
        let label = name.first == trigger && trigger != nil ? String(name.dropFirst()) : name
        self.name = label.components(separatedBy: .newlines).joined(separator: " ")
    }
}

@MainActor final class ComposerMentionAvatars {
    weak var surface: Surface?

    func prepare(_ identity: ComposerMentionIdentity, in view: NSView) {
        guard let surface, let path = avatarPath(for: identity) else { return }
        surface.transcript.media.load(path, into: view) { [client = surface.client] in try await client.avatar(path) }
    }

    func draw(_ identity: ComposerMentionIdentity, in rect: CGRect, palette: Palette, inline: Bool) {
        if identity.kind == .chat || identity.kind == .skill {
            drawReferenceMark(identity, in: rect, palette: palette)
            return
        }
        let image = avatarPath(for: identity).flatMap { surface?.transcript.media.images[$0] }
        NSGraphicsContext.saveGraphicsState()
        defer { NSGraphicsContext.restoreGraphicsState() }
        let shape = KitCorners.path(rect, radius: KitMetrics.identityRadius(for: rect.width))
        shape.addClip()
        if let image {
            let scale = max(rect.width / max(1, image.size.width), rect.height / max(1, image.size.height))
            let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
            image.draw(in: CGRect(x: rect.midX - size.width / 2, y: rect.midY - size.height / 2,
                                  width: size.width, height: size.height), from: .zero, operation: .sourceOver,
                       fraction: 1, respectFlipped: true, hints: nil)
            return
        }
        if inline || identity.captain { palette[.raised].setFill(); shape.fill() }
        let initials = identity.name.split(whereSeparator: \.isWhitespace)
            .prefix(2).compactMap(\.first).map(String.init).joined().uppercased() as NSString
        let attributes: [NSAttributedString.Key: Any] = [
            .font: NSFont.systemFont(ofSize: inline ? 9.5 : 11, weight: .medium), .foregroundColor: palette[.text],
        ]
        let size = initials.size(withAttributes: attributes)
        initials.draw(at: CGPoint(x: rect.midX - size.width / 2, y: rect.midY - size.height / 2), withAttributes: attributes)
    }

    func drawInline(_ identity: ComposerMentionIdentity, at point: CGPoint) {
        guard let surface else { return }
        let size: CGFloat = identity.kind == .skill ? 16 : 18
        let origin = CGPoint(x: point.x, y: point.y + (18 - size) / 2)
        draw(identity, in: CGRect(origin: origin, size: CGSize(width: size, height: size)),
             palette: Palette(surface.scene), inline: true)
    }

    private func drawReferenceMark(_ identity: ComposerMentionIdentity, in rect: CGRect, palette: Palette) {
        let project = identity.kind == .chat
        if project {
            palette[.raised].setFill()
            KitCorners.path(rect, radius: KitMetrics.identityRadius(for: rect.width)).fill()
        }
        let pointSize = rect.height * (project ? 0.58 : 0.8)
        let configuration = NSImage.SymbolConfiguration(pointSize: pointSize, weight: .medium)
            .applying(.init(paletteColors: [project ? palette[.text] : .systemPurple]))
        guard let symbol = NSImage(systemSymbolName: project ? "number" : "sparkles", accessibilityDescription: nil)?
            .withSymbolConfiguration(configuration) else { return }
        symbol.draw(at: CGPoint(x: rect.midX - symbol.size.width / 2, y: rect.midY - symbol.size.height / 2),
                    from: .zero, operation: .sourceOver, fraction: 1)
    }

    private func avatarPath(for identity: ComposerMentionIdentity) -> String? {
        guard let client = surface?.client else { return nil }
        if let id = identity.agentID {
            return client.sidebar.agents.first(where: { $0.id == id })?.avatarURL
        }
        guard identity.kind == .user else { return nil }
        return client.mentionOptions?.first(where: { $0.id == identity.id })?.metadata?.userAvatarURL
    }
}

final class ComposerMentionAvatarCell: NSTextAttachmentCell {
    private let identity: ComposerMentionIdentity
    private let markWidth: CGFloat
    private weak var avatars: ComposerMentionAvatars?

    init(_ identity: ComposerMentionIdentity, avatars: ComposerMentionAvatars) {
        self.identity = identity
        self.avatars = avatars
        markWidth = identity.kind == .skill ? 19.75 : 21.75
        super.init(imageCell: nil)
        setAccessibilityLabel(identity.kind == .chat || identity.kind == .skill ? identity.name : "Avatar for \(identity.name)")
    }

    required init(coder: NSCoder) { fatalError("Composer avatars are created from the chat draft") }

    nonisolated override func cellSize() -> NSSize { NSSize(width: markWidth, height: 18) }
    nonisolated override func cellBaselineOffset() -> NSPoint { NSPoint(x: 0, y: -3) }

    override func draw(withFrame cellFrame: NSRect, in controlView: NSView?) {
        avatars?.drawInline(identity, at: cellFrame.origin)
    }
}
