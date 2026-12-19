import AppKit
import NovaClient

extension Parity {
    struct TurnRequest: Decodable {
        let agentID, agentName, runID: String
        let inspected, late, evidence, reasoning, appended, latest, offline: String
        let tools: Int
    }

    struct TurnReport: Encodable {
        let agentID, runID, inspected: String
        let tools: Int
        let expanded: [String]
        let keyboardExpand, retainedRow, recovered, focusRestored, stopDeclined: Bool
        let anchorDrift, humanScroll, reconnectDrift: Double
        let reads, chatRefreshes: Int
    }

    static func turn(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(TurnRequest.self, from: data)
        let client = surface.client
        let opener = surface.transcript.turn
        guard let window = surface.window else { throw Failure(reason: "Missing #all window") }
        try await wait("Offer the engaged turn") { opener.engagement?.runID == request.runID && !opener.isHidden }
        guard opener.accessibilityLabel() == "Show \(request.agentName)’s turn details", opener.canBecomeKeyView,
            window.makeFirstResponder(opener) else { throw Failure(reason: "Turn details control lacks a label or focus") }
        try hit(opener, in: surface)
        guard let dialog = surface.activeDialog as? TurnDialog, dialog.follow === client.turn,
            dialog.follow.target.runID == request.runID, window.firstResponder === dialog.done
        else { throw Failure(reason: "Turn details did not open with focus inside") }
        var chatRefreshes = 0
        let forward = client.changed
        client.changed = { chatRefreshes += 1; forward() }
        defer { client.changed = forward }
        let trace = dialog.trace
        try await wait("Load the turn journal live") {
            dialog.follow.link == .live && trace.toolButtons.count == request.tools && text(trace).contains(request.reasoning)
        }
        let stopDeclined = try turnStopDeclines(dialog, agentName: request.agentName, in: surface)
        let buttons = trace.toolButtons
        guard let row = trace.rows["tool:" + request.inspected], let button = row.button,
            let index = buttons.firstIndex(where: { $0 === button }), window.makeFirstResponder(buttons[0])
        else { throw Failure(reason: "Missing inspected tool row") }
        for step in 0..<index { try chatKey(buttons[step], 125) }
        guard window.firstResponder === button else { throw Failure(reason: "ArrowDown did not reach the inspected tool") }
        try chatKey(button, 49)
        guard row.expanded, trace.expanded == ["tool:" + request.inspected], !row.body.isHidden,
            row.body.stringValue.contains(request.evidence), button.accessibilityValue() as? Int == 1,
            button.accessibilityRole() == .disclosureTriangle, window.firstResponder === button
        else { throw Failure(reason: "Space did not expand the inspected tool evidence") }
        let clip = dialog.scroll.contentView
        clip.scroll(to: CGPoint(x: 0, y: min(max(0, row.frame.minY - 60), trace.frame.height - clip.bounds.height)))
        dialog.scroll.reflectScrolledClipView(clip)
        func position() -> CGFloat { row.frame.minY - clip.bounds.minY }
        let before = position()
        guard before >= 0, before < clip.bounds.height - 40 else { throw Failure(reason: "Inspected tool not in view") }

        try signal("turn-expanded", in: output)
        try await wait("Receive late evidence above the inspected tool") {
            trace.rows["tool:" + request.late] != nil && text(trace).contains(request.appended)
        }
        let anchorDrift = abs(position() - before)
        guard anchorDrift < 2, trace.rows["tool:" + request.inspected] === row, row.expanded,
            window.firstResponder === button, chatRefreshes == 0,
            trace.toolButtons.firstIndex(where: { $0 === button }) == index + 1
        else { throw Failure(reason: "Late evidence moved, collapsed or replaced the inspected tool") }

        let resting = position()
        guard let event = CGEvent(scrollWheelEvent2Source: nil, units: .pixel, wheelCount: 1, wheel1: -160, wheel2: 0, wheel3: 0),
            let wheel = NSEvent(cgEvent: event),
            let pointed = surface.hitTest(surface.convert(CGPoint(x: dialog.frame.midX, y: dialog.frame.midY), to: surface.superview)),
            pointed.isDescendant(of: dialog.scroll)
        else { throw Failure(reason: "The turn activity does not receive the pointer") }
        dialog.scroll.scrollWheel(with: wheel)
        try await wait("Scroll the turn by hand") { resting - position() > 80 }
        let humanScroll = resting - position()
        let scrolled = position()
        try signal("turn-scrolled", in: output)
        try await wait("Receive the latest reasoning") { text(trace).contains(request.latest) }
        guard abs(position() - scrolled) < 2, row.expanded, trace.rows["tool:" + request.inspected] === row
        else { throw Failure(reason: "Latest reasoning moved the reader") }

        clip.scroll(to: CGPoint(x: 0, y: min(max(0, row.frame.minY - 60), trace.frame.height - clip.bounds.height)))
        dialog.scroll.reflectScrolledClipView(clip)
        let held = position()
        NotificationCenter.default.post(name: NSApplication.didHideNotification, object: NSApp)
        guard dialog.follow.link == .paused, !dialog.follow.isFollowing else { throw Failure(reason: "Hiding kept the stream") }
        try signal("turn-offline", in: output)
        try await wait("Store evidence while Nova is away") {
            FileManager.default.fileExists(atPath: output.appendingPathComponent("turn-online").path)
        }
        guard !text(trace).contains(request.offline) else { throw Failure(reason: "Read while paused") }
        NotificationCenter.default.post(name: NSApplication.didUnhideNotification, object: NSApp)
        try await wait("Reconnect and recover stored evidence") {
            dialog.follow.link == .live && text(trace).contains(request.offline)
        }
        let reconnectDrift = abs(position() - held)
        guard reconnectDrift < 2, row.expanded, trace.rows["tool:" + request.inspected] === row,
            window.firstResponder === button, chatRefreshes == 0, dialog.subtitle.stringValue.hasSuffix("Live")
        else { throw Failure(reason: "Reconnect lost the inspected tool, its place or focus") }
        let png = try surface.renderer.snapshot(
            surface.scene, time: surface.time,
            overlays: [surface.transcript.scroll, surface.transcript.engagement, surface.transcript.turn,
                       surface.editorScroll, dialog])
        try png.write(to: output.appendingPathComponent("nova.png"))
        let reads = dialog.follow.reads
        try chatKey(button, 53)
        let focusRestored = surface.activeDialog == nil && window.firstResponder === opener && client.turn == nil
        guard focusRestored else { throw Failure(reason: "Escape did not close turn details back to its opener") }
        client.changed = forward
        try await cycleFixtureAgent(request, in: surface, output: output)
        return TurnReport(agentID: request.agentID, runID: request.runID, inspected: request.inspected,
            tools: trace.toolButtons.count, expanded: trace.expanded.sorted(),
            keyboardExpand: true, retainedRow: true, recovered: true, focusRestored: focusRestored,
            stopDeclined: stopDeclined,
            anchorDrift: anchorDrift, humanScroll: humanScroll, reconnectDrift: reconnectDrift,
            reads: reads, chatRefreshes: chatRefreshes)
    }

    private static func text(_ trace: TurnTraceView) -> String {
        trace.order.map { ($0.button?.title ?? "") + "\n" + $0.body.stringValue }.joined(separator: "\n")
    }

    private static func signal(_ name: String, in output: URL) throws {
        try Data().write(to: output.appendingPathComponent(name))
    }
}
