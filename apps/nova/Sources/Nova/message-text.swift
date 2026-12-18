import AppKit
import HausKit

private final class MessageHighlight: NSView {
    private let path: NSBezierPath
    private let tint: NSColor

    init(_ row: MessageRow, tint: NSColor) {
        self.path = row.bubble
        self.tint = tint
        super.init(frame: row.box)
        path.transform(using: .init(translationByX: -row.box.minX, byY: -row.box.minY))
    }

    required init?(coder: NSCoder) { nil }
    override var isFlipped: Bool { true }
    override func hitTest(_ point: NSPoint) -> NSView? { nil }

    override func draw(_ dirtyRect: NSRect) {
        tint.setFill()
        path.fill()
    }
}

final class MessageText: KitMessageText {
    weak var transcript: Transcript?
    weak var highlight: NSView?

    override func draw(_ dirtyRect: NSRect) {
        if let transcript, let surface = transcript.surface {
            let colors = Palette(surface.scene)
            for row in transcript.rows where dirtyRect.intersects(row.box) && row.body {
                let path = row.bubble
                colors[row.mine ? .accent : row.end ? .peer_bubble : .agent_bubble].setFill()
                path.fill()
                if let reply = transcript.focusedReply, reply == row.message.id {
                    colors[.accent].setStroke()
                    path.lineWidth = 2
                    path.stroke()
                }
                for code in row.code where dirtyRect.intersects(code.box) {
                    code.draw(colors)
                }
            }
        }
        super.draw(dirtyRect)
    }

    func flash(_ row: MessageRow) {
        guard let transcript, let surface = transcript.surface else { return }
        let tint = Palette(surface.scene)[.accent].withAlphaComponent(0.24)
        let mark = MessageHighlight(row, tint: tint)
        mark.wantsLayer = true
        mark.setAccessibilityElement(false)
        addSubview(mark)
        highlight?.removeFromSuperview()
        highlight = mark
        NSAnimationContext.runAnimationGroup { animation in
            animation.duration = NSWorkspace.shared.accessibilityDisplayShouldReduceMotion ? 0 : 0.9
            mark.animator().alphaValue = 0
        } completionHandler: {
            Task { @MainActor in mark.removeFromSuperview() }
        }
    }

    override var keyboardMessage: (id: String, range: NSRange)? {
        let row = transcript?.rows.first {
            $0.message.posted != nil && NSLocationInRange(selectedRange().location, $0.range) && visibleRect.intersects($0.box)
        } ?? transcript?.rows.last { $0.message.posted != nil && visibleRect.intersects($0.box) }
        guard let row, let id = row.message.id else { return nil }
        return (id, row.range)
    }
}

private extension MessageRow {
    var bubble: NSBezierPath {
        let r = min(KitMetrics.bubbleRadius, box.width/2, box.height/2)
        let tl = !end && follows ? r/3 : r
        let tr = end && follows ? r/3 : r
        let br = end && continues ? r/3 : r
        let bl = !end && continues ? r/3 : r
        let a = CGPoint(x: box.minX, y: box.minY)
        let b = CGPoint(x: box.maxX, y: box.minY)
        let c = CGPoint(x: box.maxX, y: box.maxY)
        let d = CGPoint(x: box.minX, y: box.maxY)
        let path = NSBezierPath()
        path.move(to: .init(x: box.midX, y: box.minY))
        for (from, to, radius) in [(b,c,tr),(c,d,br),(d,a,bl),(a,b,tl)] {
            path.appendArc(from: from, to: to, radius: radius)
        }
        path.close()
        return path
    }
}
