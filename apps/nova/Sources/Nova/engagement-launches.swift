import AppKit
import NovaClient

@MainActor final class EngagementLaunches: NSView {
    private struct Launch {
        let face: ChatEngagementFace
        let origin: CGPoint
        let start: CFTimeInterval
        let direction: CGFloat
    }

    private var active: [Launch] = []
    private var animation: Task<Void, Never>?
    private var last: (face: ChatEngagementFace, start: CFTimeInterval)?
    private var direction: CGFloat = 1
    var canPresent: () -> Bool = { false }

    override var isFlipped: Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    func clear() {
        animation?.cancel()
        animation = nil
        active.removeAll()
        last = nil
        isHidden = true
    }

    func play(_ faces: [ChatEngagementFace], from origin: CGPoint) {
        guard canPresent() else { clear(); return }
        for face in faces { admit(face, from: origin) }
        guard !active.isEmpty, animation == nil else { return }
        isHidden = false
        setAccessibilityElement(false)
        animation = Task { [weak self] in
            while let self, !Task.isCancelled {
                guard canPresent() else { clear(); return }
                let now = CACurrentMediaTime()
                active.removeAll { now - $0.start >= 1 }
                if active.isEmpty {
                    animation = nil
                    isHidden = true
                    return
                }
                needsDisplay = true
                try? await Task.sleep(for: .milliseconds(16))
            }
        }
    }

    func isShowing(_ face: ChatEngagementFace) -> Bool {
        let now = CACurrentMediaTime()
        return active.contains { $0.face == face && (0.14..<0.7).contains(now - $0.start) }
    }

    private func admit(_ face: ChatEngagementFace, from origin: CGPoint) {
        let now = CACurrentMediaTime()
        let since = last.map { now - $0.start } ?? .infinity
        guard active.count < 6, !(last?.face == face && since < 0.35) else { return }
        guard face.hasPriority || since >= 0.35 else { return }
        let delay = face.hasPriority ? max(0, 0.20 - since) : 0
        guard delay < 0.5 else { return }
        let start = now + delay
        direction *= -1
        active.append(.init(face: face, origin: origin, start: start, direction: direction))
        last = (face, start)
    }

    override func draw(_ dirtyRect: NSRect) {
        guard let context = NSGraphicsContext.current?.cgContext else { return }
        let now = CACurrentMediaTime()
        let reduced = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion
        let attributes: [NSAttributedString.Key: Any] = [
            .font: NSFont(name: "Apple Color Emoji", size: 20) ?? NSFont.systemFont(ofSize: 20),
        ]
        for item in active {
            let t = now - item.start
            guard (0..<1).contains(t) else { continue }
            let alpha = min(1, t / 0.14, (1 - t) / 0.45)
            let rise = reduced ? 20 : 56 * (1 - pow(1 - t, 2.4))
            let travel = reduced ? 0 : item.direction * 18 * t
            let glyph = item.face.rawValue as NSString
            let size = glyph.size(withAttributes: attributes)
            context.saveGState()
            context.setAlpha(alpha)
            context.translateBy(x: item.origin.x + travel, y: item.origin.y - rise)
            if !reduced {
                let scale = 0.6 + min(1, t / 0.2) * 0.5 - max(0, t - 0.2) * 0.25
                context.rotate(by: item.direction * 0.20 * t)
                context.scaleBy(x: scale, y: scale)
            }
            glyph.draw(at: CGPoint(x: -size.width / 2, y: -size.height / 2), withAttributes: attributes)
            context.restoreGState()
        }
    }
}
