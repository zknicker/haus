import AppKit
import HausModels
import NovaClient

extension Parity {
    private struct LiveRequest: Decodable {
        enum Scenario: String, Decodable { case smoke, interrupt, recover, code }
        let scenario: Scenario
        let serverId, computerId, projectId, modelId, prompt, expected: String
    }

    private struct LiveReport: Codable {
        let taskId, chatId, agentId, modelId: String
        var runId: String?
        var replyId: String?
        var tools = 0
        var restored = false
        var restarted = false
        var answered = false
    }

    static func liveTask(_ surface: Surface, output: URL, restoring: Bool) async throws {
        let request = try JSONDecoder().decode(LiveRequest.self, from: Data(contentsOf: output.appendingPathComponent("request.json")))
        let receipt = output.appendingPathComponent("live.json")
        let client = surface.client
        let draft = "Keep this unsent through relaunch"
        try await wait("Connect to the isolated Server") { client.connection == .live && client.workspaceReady == nil }
        guard request.serverId == client.server?.id else { throw Failure(reason: "Wrong Server for live Task") }
        if restoring {
            var prior = try JSONDecoder().decode(LiveReport.self, from: Data(contentsOf: receipt))
            try await wait("Recover the same Task, reply and unsent draft") {
                client.selectedTask?.id == prior.taskId && client.chatID == prior.chatId
                    && surface.editor.string == draft && client.draft.text == draft
                    && client.messages?.filter { $0.id == prior.replyId }.count == 1
                    && surface.transcript.view.string.contains(request.expected)
            }
            try capture(surface, to: output.appendingPathComponent("nova-restored.png"))
            prior.restored = true
            try JSONEncoder().encode(prior).write(to: receipt, options: .atomic)
            return
        }
        let home = client.home
        try await wait("Load Home") { client.destination == .home && home.ready }
        home.choose(.project, id: request.projectId)
        home.choose(.machine, id: request.computerId)
        home.choose(.model, id: request.modelId)
        guard home.selected(.model)?.id == request.modelId, home.selected(.machine)?.id == request.computerId,
            home.selected(.project)?.id == request.projectId, home.notice == nil
        else { throw Failure(reason: home.notice ?? "Missing live Task selection") }
        try clickComposerPadding(surface.promptScroll.frame, in: surface)
        surface.prompt.insertText(request.prompt, replacementRange: surface.prompt.selectedRange())
        try capture(surface, to: output.appendingPathComponent("nova-prompt.png"))
        try press("Send", in: surface)
        try await wait("Open the new Task") { client.selectedTask != nil || home.failure != nil }
        guard let task = client.selectedTask, let agent = task.agentID, let chat = task.chatID,
            task.model == request.modelId, task.computerID == request.computerId, task.projectID == request.projectId
        else { throw Failure(reason: home.failure ?? "Task routing changed") }
        var report = LiveReport(taskId: task.id, chatId: chat, agentId: agent, modelId: request.modelId)
        try JSONEncoder().encode(report).write(to: receipt, options: .atomic)
        try await wait("Load the first message") { client.messages?.first?.content == request.prompt }
        try capture(surface, to: output.appendingPathComponent("nova-task.png"))
        let button = surface.transcript.turn
        try await wait("Wait for live Task activity", timeout: .seconds(150)) {
            button.engagement?.agentID == agent && !button.step.isHidden
        }
        if let run = button.engagement {
            report.runId = run.runID
            try capture(surface, to: output.appendingPathComponent("nova-working.png"))
            try hit(button, in: surface)
            guard let dialog = surface.activeDialog as? TurnDialog,
                dialog.follow.target.runID == run.runID else { throw Failure(reason: "Task lost the live turn") }
            if request.scenario == .interrupt || request.scenario == .recover {
                try await interrupt(surface, dialog, output, reopen: request.scenario == .recover)
                report.restarted = true
            } else {
                try await wait("Inspect the live journal", timeout: .seconds(150)) {
                    !dialog.trace.toolButtons.isEmpty || !client.isRunning(dialog.follow)
                }
                report.tools = dialog.trace.toolButtons.count
                if let tool = dialog.trace.toolButtons.first {
                    _ = tool.accessibilityPerformPress()
                    try capture(surface, to: output.appendingPathComponent("nova-tools.png"))
                }
                dialog.dismiss()
            }
        }

        if request.scenario == .code {
            try await answerInChat(surface, output)
            report.answered = true
        }
        func replies() -> [ChatMessage] {
            (client.messages ?? []).filter {
                guard case .agent(let id, _) = $0.author else { return false }
                return id == agent && $0.content.contains(request.expected) && $0.runID != nil
            }
        }
        try await wait("Render one confirmed Task reply", timeout: .seconds(150)) {
            replies().count == 1 && surface.transcript.view.string.contains(request.expected)
        }
        report.replyId = replies().first?.id
        try await wait("Clear the finished run") { button.isHidden && button.step.isHidden }
        try capture(surface, to: output.appendingPathComponent("nova-done.png"))
        try type(draft, in: surface)
        try lifetime.saveWorkspace()
        try JSONEncoder().encode(report).write(to: receipt, options: .atomic)
    }

    private static func interrupt(_ surface: Surface, _ dialog: TurnDialog, _ output: URL, reopen: Bool) async throws {
        try await wait("Offer Stop for the Task") { !dialog.stopButton.isHidden }
        try hit(dialog.stopButton, in: surface)
        try hit(dialog.prompt.confirm, in: surface)
        try await wait("Confirm Stop and offer Start") { dialog.offersStart && !dialog.startButton.isHidden }
        try capture(surface, to: output.appendingPathComponent("nova-stopped.png"))
        try await wait("Wait for the interrupted run to leave") { surface.client.engagedRuns.isEmpty }
        if reopen {
            dialog.dismiss()
            guard let task = surface.client.selectedTask else { throw Failure(reason: "Task missing after Stop") }
            let details = try await findStoppedTask(task.id, in: surface)
            try await wait("Recover Start from Task details") { !details.startButton.isHidden }
            try capture(surface, to: output.appendingPathComponent("nova-recover.png"))
            guard details.startButton.nextKeyView === details.openButton else {
                throw Failure(reason: "Start is outside the Task key loop")
            }
            try pressFocusedStart(details.startButton, done: details.doneButton)
            try await wait("Read back delivery") { !details.busy && details.details?.stoppedAgentID == nil }
            try hit(details.openButton, in: surface)
            try await wait("Reopen the stopped Task") {
                surface.client.selectedTask?.id == task.id && surface.client.messages != nil
            }
        } else {
            try pressFocusedStart(dialog.startButton, done: dialog.done)
            try await wait("Confirm Start") { dialog.starting == nil && !dialog.agentStopped }
            dialog.dismiss()
        }
        try type("Please reply here with exactly Harbor resumed now. No other work.", in: surface)
        try press("Send", in: surface)
    }

    private static func findStoppedTask(_ id: String, in surface: Surface) async throws -> TaskDetailsDialog {
        guard let window = surface.window,
            let key = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: [.command, .option],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
                characters: "3", charactersIgnoringModifiers: "3", isARepeat: false, keyCode: 20),
            NSApp.mainMenu?.performKeyEquivalent(with: key) == true
        else { throw Failure(reason: "Option-Command-3 did not open Find tasks") }
        let sections = surface.client.sections
        try await wait("List the stopped Task") {
            sections.current == .tasks && sections.rows?.contains { $0.id == id } == true
        }
        surface.focusEntry(id)
        try stroke(49, " ", on: window.firstResponder as? TargetButton)
        guard let details = surface.activeDialog as? TaskDetailsDialog, details.taskID == id
        else { throw Failure(reason: "Find tasks did not open the stopped Task") }
        return details
    }

    private static func pressFocusedStart(_ button: NSButton, done: NSButton) throws {
        guard let window = button.window, button.canBecomeKeyView, window.makeFirstResponder(button)
        else { throw Failure(reason: "Cannot focus Start") }
        _ = button.accessibilityPerformPress()
        guard window.firstResponder === done else { throw Failure(reason: "Start did not move focus to Done") }
    }

    private static func answerInChat(_ surface: Surface, _ output: URL) async throws {
        let blocks = surface.transcript.blocks
        try await wait("Receive the Agent’s Decision", timeout: .seconds(150)) { !blocks.answers.isEmpty }
        guard let answer = blocks.answers.values.first else { throw Failure(reason: "Missing Decision") }
        try capture(surface, to: output.appendingPathComponent("nova-question.png"))
        surface.window?.makeFirstResponder(answer)
        try stroke(36, "\r", on: answer)
        try await wait("Show the Agent’s choices") { surface.decisionDialog != nil }
        guard let dialog = surface.decisionDialog, dialog.decision.id == answer.decisionID,
            let choice = dialog.choices.first(where: { $0.title == "Apply fix" })
        else { throw Failure(reason: "Missing requested Decision option") }
        try capture(surface, to: output.appendingPathComponent("nova-choice.png"))
        try hit(choice, in: surface)
        try await wait("Answer once and return to the Task") {
            dialog.outcome == .answered && surface.activeDialog == nil && blocks.answers.isEmpty
        }
    }
}
