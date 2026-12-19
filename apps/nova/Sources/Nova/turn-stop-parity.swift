import AppKit
import NovaClient

extension Parity {
    /// Opens Stop's question twice and declines it both ways, Return and Escape. Never
    /// confirms: nothing here may send `agent.stop`. Answers whether Stop was offered.
    static func turnStopDeclines(_ dialog: TurnDialog, agentName: String, in surface: Surface) throws -> Bool {
        let client = surface.client
        guard client.canStopAgents else {
            guard dialog.stopButton.isHidden else { throw Failure(reason: "Stop offered to a viewer who cannot stop") }
            return false
        }
        guard let window = surface.window, client.isRunning(dialog.follow), !dialog.stopButton.isHidden,
            dialog.stopButton.canBecomeKeyView, dialog.stopButton.accessibilityLabel() == "Stop \(agentName)…",
            dialog.stopping == nil, !dialog.isConfirmingStop, dialog.startButton.isHidden
        else { throw Failure(reason: "Stop missing, unlabeled or already asking for a running turn") }
        let prompt = dialog.prompt

        // The opener hides during the AX action. Verify the resulting prompt and focus.
        _ = dialog.stopButton.accessibilityPerformPress()
        try asking(dialog, window: window)
        guard let enter = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [],
            timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
            characters: "\r", charactersIgnoringModifiers: "\r", isARepeat: false, keyCode: 36),
            dialog.performKeyEquivalent(with: enter)
        else { throw Failure(reason: "Return did not reach Keep Running") }
        try declined(dialog, window: window, how: "Return")

        try hit(dialog.stopButton, in: surface)
        try asking(dialog, window: window)
        try chatKey(prompt.keep, 53)
        try declined(dialog, window: window, how: "Escape")
        guard surface.activeDialog === dialog else { throw Failure(reason: "Escape closed turn details instead of the question") }
        return true
    }

    /// The parity process is restricted to its disposable Server and the harness's recording runner.
    static func cycleFixtureAgent(_ request: TurnRequest, in surface: Surface, output: URL) async throws {
        _ = try port()
        try hit(surface.transcript.turn, in: surface)
        guard let dialog = surface.activeDialog as? TurnDialog,
            dialog.follow.target.agentID == request.agentID, dialog.follow.target.runID == request.runID
        else { throw Failure(reason: "The fixture turn changed before Stop") }
        try await wait("Offer Stop on the recording runner") { !dialog.stopButton.isHidden }
        try hit(dialog.stopButton, in: surface)
        try capture(surface, to: output.appendingPathComponent("nova-stop.png"))
        try hit(dialog.prompt.confirm, in: surface)
        guard !dialog.done.isHidden, dialog.done.isEnabled, !dialog.isConfirmingStop else {
            throw Failure(reason: "Stop left the reader trapped while awaiting the Server")
        }
        try await wait("Read the Stop response") { dialog.stopping == nil }
        guard dialog.stopSettled, dialog.stopButton.isHidden else {
            throw Failure(reason: "Stop failed: " + (dialog.stopNotice ?? "missing receipt"))
        }
        // Offered, never pressed here: this journey starts the Agent from its profile.
        guard dialog.agentStopped, !dialog.startButton.isHidden, dialog.startButton.canBecomeKeyView,
            dialog.startButton.isEnabled, dialog.startButton.accessibilityLabel() == "Start \(dialog.agentName)",
            dialog.startButton.nextKeyView === dialog.done
        else { throw Failure(reason: "Turn details did not offer Start after a confirmed Stop") }
        dialog.dismiss()
        surface.showCaptainProfile(agentID: request.agentID)
        guard let panel = surface.openCaptainProfile else { throw Failure(reason: "No Captain profile") }
        try await wait("Read the stopped Agent from the Server") { panel.profile?.stopped == true }
        try capture(surface, to: output.appendingPathComponent("nova-stopped.png"))
        try hit(panel.start, in: surface)
        try await wait("Accept Start and reload the profile") { panel.start.isHidden && panel.profile?.stopped == false }
        panel.dismiss()
        let current = try await surface.client.captainProfile(agentID: request.agentID)
        guard !current.stopped else { throw Failure(reason: "The Server still reports a stopped Agent") }
    }

    private static func asking(_ dialog: TurnDialog, window: NSWindow) throws {
        let prompt = dialog.prompt
        guard dialog.isConfirmingStop, dialog.stopping == nil, dialog.done.isHidden, dialog.stopButton.isHidden,
            window.firstResponder === prompt.keep, prompt.keep.keyEquivalent == "\r",
            prompt.confirm.keyEquivalent.isEmpty, prompt.confirm.hasDestructiveAction,
            prompt.confirm.nextKeyView === prompt.keep, prompt.keep.nextKeyView === prompt.confirm,
            prompt.message.stringValue.contains("every chat"), prompt.confirm.isEnabled
        else { throw Failure(reason: "Stop's question lacks focus, its consequence or a safe default") }
    }

    private static func declined(_ dialog: TurnDialog, window: NSWindow, how: String) throws {
        guard !dialog.isConfirmingStop, dialog.stopping == nil, dialog.stopNotice == nil, !dialog.stopSettled,
            !dialog.done.isHidden, !dialog.stopButton.isHidden, window.firstResponder === dialog.stopButton,
            dialog.host?.client.isRunning(dialog.follow) == true
        else { throw Failure(reason: "\(how) did not keep the Agent running with focus on Stop") }
    }
}
