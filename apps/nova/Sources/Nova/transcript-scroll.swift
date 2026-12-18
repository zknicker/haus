import AppKit
import HausKit
import NovaClient

// This button floats above TextKit. Revealing it never changes the reading viewport.
final class LatestMessageButton: NSButton {
    private var resting = NSColor.controlBackgroundColor
    private var hover = NSColor.controlBackgroundColor
    private var inside = false
    private var tracking: NSTrackingArea?

    init() {
        super.init(frame: .zero)
        image = NSImage(systemSymbolName: "arrow.down", accessibilityDescription: nil)?
            .withSymbolConfiguration(.init(pointSize: 11, weight: .semibold))
        imagePosition = .imageOnly
        isBordered = false
        toolTip = "Jump to latest message"
        setAccessibilityLabel(toolTip)
        isHidden = true
    }

    required init?(coder: NSCoder) { nil }

    func apply(_ palette: Palette) {
        resting = palette[.raised]
        hover = palette[.default_hover]
        contentTintColor = palette[.text]
        needsDisplay = true
    }

    override func updateTrackingAreas() {
        super.updateTrackingAreas()
        if let tracking { removeTrackingArea(tracking) }
        let area = NSTrackingArea(rect: .zero, options: [.activeInKeyWindow, .mouseEnteredAndExited, .inVisibleRect], owner: self)
        addTrackingArea(area)
        tracking = area
    }

    override func mouseEntered(with event: NSEvent) { inside = true; needsDisplay = true }
    override func mouseExited(with event: NSEvent) { inside = false; needsDisplay = true }

    override func draw(_ dirtyRect: NSRect) {
        (inside || isHighlighted ? hover : resting).setFill()
        NSBezierPath(ovalIn: bounds).fill()
        super.draw(dirtyRect)
    }
}

@MainActor final class TranscriptScrollMotion {
    private var animation: Task<Void, Never>?
    private(set) var driving = false
    var isFollowing: Bool { animation != nil }

    func cancel() {
        animation?.cancel()
        animation = nil
    }

    func followEnd(of view: NSTextView) {
        cancel()
        let from = view.visibleRect.minY
        let target = max(0, view.bounds.maxY - view.visibleRect.height)
        if NSWorkspace.shared.accessibilityDisplayShouldReduceMotion || target - from < 1 {
            move(view, to: target)
            return
        }
        animation = Task { [weak self, weak view] in
            let start = ProcessInfo.processInfo.systemUptime
            while !Task.isCancelled, let self, let view {
                let phase = min(1, (ProcessInfo.processInfo.systemUptime - start) / 0.18)
                let remainder = 1 - phase
                move(view, to: target - (target - from) * remainder * remainder * remainder)
                if phase == 1 {
                    animation = nil
                    break
                }
                try? await Task.sleep(for: .milliseconds(16))
            }
        }
    }

    private func move(_ view: NSTextView, to y: CGFloat) {
        driving = true
        view.scroll(CGPoint(x: 0, y: y))
        driving = false
    }
}

@MainActor struct TranscriptSelection {
    private struct Mark {
        let message: TranscriptEntry
        let offset: Int

        init?(_ location: Int, rows: [MessageRow]) {
            guard let row = rows.last(where: { $0.range.location <= location }) else { return nil }
            message = row.message
            offset = location - row.range.location
        }

        func location(in rows: [MessageRow]) -> Int? {
            rows.first { $0.message.sameRow(as: message) }.map { $0.range.location + offset }
        }
    }

    private let start, end: Mark
    private let string: String

    init?(_ view: NSTextView, rows: [MessageRow]) {
        let selected = view.selectedRange()
        guard let text = view.textStorage?.mutableString,
            selected.location != NSNotFound, NSMaxRange(selected) <= text.length,
            let start = Mark(selected.location, rows: rows),
            let end = Mark(NSMaxRange(selected), rows: rows) else { return nil }
        self.start = start
        self.end = end
        string = text.substring(with: selected)
    }

    func restore(in view: NSTextView, rows: [MessageRow]) {
        guard let text = view.textStorage?.mutableString,
            let start = start.location(in: rows), let end = end.location(in: rows),
            start <= end, end <= text.length else { return }
        let range = NSRange(location: start, length: end - start)
        if text.substring(with: range) == string { view.setSelectedRange(range) }
    }
}

extension Surface {
    var isReadingWindow: Bool {
        commands.isHidden && !actions.modal && viewer.isHidden && NSApp.isActive && window?.isKeyWindow == true
            && window?.occlusionState.contains(.visible) == true
    }

    @objc func viewportChanged() {
        guard !transcript.updating, let chatID = client.chatID else { return }
        actions.reposition(in: self)
        client.followMessages(in: chatID, atEnd: transcript.followsIncoming)
        let reading = isReadingWindow
        let sequence = reading ? transcript.visibleSequence(in: chatID) : 0
        client.visible(chatID: chatID, sequence: sequence, focused: reading)
    }
}
