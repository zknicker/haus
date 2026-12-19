import AppKit

extension Parity {
    private struct EngagementRequest: Decodable {
        let agentID, label, interim, reply: String
    }

    private struct EngagementReport: Encodable {
        let agentID, label, interim, reply: String
        let heldBeforeReply: Bool
    }

    static func verifyEngagements(_ surface: Surface, _ data: Data, output: URL) async throws -> any Encodable {
        let request = try JSONDecoder().decode(EngagementRequest.self, from: data)
        let client = surface.client
        let transcript = surface.transcript
        let strip = transcript.engagement
        strip.renderOffscreenForComparison = true
        defer {
            strip.renderOffscreenForComparison = false
            strip.didPresent = nil
        }
        try await wait("Read the initial engagement snapshot") { client.hasEngagementSnapshot }
        guard strip.isHidden, strip.frame.height == EngagementStrip.height else {
            throw Failure(reason: "Idle chat did not reserve the typing strip")
        }
        let frame = transcript.scroll.frame
        let editor = surface.editorScroll.frame
        try signal("ready")
        try await wait("Show the Captain after the real visibility receipt") {
            strip.visibleAgentIDs == [request.agentID] && !strip.isHidden && strip.launches.isShowing(.thinking)
        }
        guard strip.accessibilityLabel() == request.label, strip.isAccessibilityElement(),
            transcript.scroll.frame == frame, surface.editorScroll.frame == editor
        else { throw Failure(reason: "Live engagement moved the composer or lost the Captain’s accessible name") }
        try captureFace("live")

        try press("#product", in: surface)
        try await wait("No activity from the abandoned chat") { client.hasEngagementSnapshot && strip.isHidden }
        try press("#all", in: surface)
        try await wait("Recover the Captain from the returning chat snapshot") {
            client.hasEngagementSnapshot && strip.visibleAgentIDs == [request.agentID] && !strip.isHidden
        }
        var clearedBeforeReply = false
        var heldBeforeReply = false
        strip.didPresent = {
            if !transcript.rows.contains(where: { $0.message.posted?.content == request.reply }) {
                if strip.isHidden { clearedBeforeReply = true }
                if client.isHoldingEngagementForReply && !strip.isHidden { heldBeforeReply = true }
            }
        }
        try signal("recovered")
        try await wait("Keep typing after the interim reply appears") {
            !strip.isHidden && transcript.rows.contains { $0.message.posted?.content == request.interim }
        }
        let draft = "Can you share the next step?"
        let caret = NSRange(location: 8, length: 0)
        surface.focusComposer()
        surface.editor.insertText(draft, replacementRange: NSRange(location: 0, length: 0))
        surface.editor.setSelectedRange(caret)
        try signal("interim")
        try await wait("Present the final reply and launch its confirmation face") {
            strip.isHidden && strip.launches.isShowing(.reply)
                && transcript.rows.contains { $0.message.posted?.content == request.reply }
        }
        guard !clearedBeforeReply else { throw Failure(reason: "Typing cleared before the final reply reached the transcript") }
        guard strip.frame.height == EngagementStrip.height, transcript.scroll.frame == frame,
            surface.editorScroll.frame == editor else { throw Failure(reason: "The finished turn shifted the chat layout") }
        try captureFace("settled")
        guard let row = transcript.rows.first(where: { $0.message.posted?.content == request.reply }),
            let runID = row.message.posted?.runID, surface.window?.firstResponder === surface.editor,
            surface.editor.string == draft, surface.editor.selectedRange() == caret
        else { throw Failure(reason: "The final reply lost its run or disturbed the draft") }
        try expose(row, in: surface, context: true)
        try capture(surface, to: output.appendingPathComponent("nova-engagement-menu.png"))
        try messageAction("View turn details", in: surface)
        guard let dialog = surface.activeDialog as? TurnDialog, dialog.follow.target.runID == runID,
            dialog.follow.target.agentID == request.agentID, dialog.stopButton.isHidden
        else { throw Failure(reason: "The reply didn’t open its own turn in read-only mode") }
        try await wait("Read the posted turn") { dialog.follow.reads > 0 }
        try chatKey(dialog.done, 53)
        guard surface.activeDialog == nil, client.turn == nil, surface.editor.string == draft,
            surface.editor.selectedRange() == caret
        else { throw Failure(reason: "Closing turn history lost the draft or left the journal open") }
        try verifyAuthorMention(surface)
        return EngagementReport(agentID: request.agentID, label: request.label, interim: request.interim,
                                reply: request.reply, heldBeforeReply: heldBeforeReply)

        func signal(_ state: String) throws {
            try state.write(to: output.appendingPathComponent("nova-engagement-\(state)"), atomically: true, encoding: .utf8)
        }

        func captureFace(_ state: String) throws {
            let image = try surface.renderer.snapshot(surface.scene, time: surface.time,
                overlays: [transcript.scroll, strip, strip.launches, surface.editorScroll, surface.files])
            try image.write(to: output.appendingPathComponent("nova-engagement-\(state).png"))
        }
    }
}
