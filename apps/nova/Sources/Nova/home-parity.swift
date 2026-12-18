import AppKit
import Display
import HausKit
import NovaClient

extension Parity {
    private struct TaskReport: Encodable {
        let taskId, shortId, chatId, messageId, prompt: String
        let sequence: Int
        let projectId, computerId, model, effort: String
    }

    static func home(_ surface: Surface, prompt: String, output: URL) async throws {
        let client = surface.client
        let home = client.home
        var unavailablePickerWasEnabled = false
        try await wait("Load Home") {
            if let target = surface.projectTarget, home.options(.project).isEmpty {
                unavailablePickerWasEnabled = unavailablePickerWasEnabled
                    || target.type != .disabled || surface.projectPicker.isEnabled
            }
            return client.connection == .live && client.destination == .home && home.ready
                && surface.window != nil
                && !surface.prompt.isHiddenOrHasHiddenAncestor
        }
        guard !unavailablePickerWasEnabled else { throw Failure(reason: "Project picker was enabled before Projects loaded") }
        func choose(_ picker: Home.Picker, _ name: String) throws {
            let button = try target(picker.title + " · " + home.label(picker), in: surface)
            guard let menu = surface.pickerMenu(button), let item = menu.item(withTitle: name),
                item.isEnabled, item.state == .off
            else {
                throw Failure(reason: "Expected a different \(picker.title) in \(home.options(picker))")
            }
            menu.performActionForItem(at: menu.index(of: item))
            guard button.title == picker.title + " · " + name else {
                throw Failure(reason: "Picker did not display \(name)")
            }
        }
        let picker = surface.projectPicker
        guard let window = surface.window, let target = surface.projectTarget, target.type == .target,
            let cell = picker.cell, picker.isEnabled,
            window.makeFirstResponder(picker), window.firstResponder === picker,
            cell.accessibilityRole() == .popUpButton, cell.accessibilityLabel() == "Project",
            cell.accessibilityValue() as? String == home.label(.project),
            surface.hitTest(surface.convert(CGPoint(x: target.bounds.midX, y: target.bounds.midY),
                                           to: surface.superview)) === picker,
            let menu = picker.menu, let planning = menu.item(withTitle: "planning"),
            planning.isEnabled, planning.state == .off
        else { throw Failure(reason: "Native Project picker is missing or unreachable") }
        let selected = picker.selectedID
        try chatKey(picker, 48)
        guard window.firstResponder === surface.prompt else {
            throw Failure(reason: "Tab from Project did not focus the prompt")
        }
        try chatKey(surface.prompt, 48)
        let machine = try Self.target("Machine · " + home.label(.machine), in: surface)
        guard window.firstResponder === machine, window.makeFirstResponder(surface.prompt) else {
            throw Failure(reason: "Tab from the prompt did not focus Machine")
        }
        try chatKey(surface.prompt, 48, flags: .shift)
        guard window.firstResponder === picker, picker.selectedID == selected else {
            throw Failure(reason: "Shift-Tab from the prompt did not return to Project")
        }
        surface.showCommands()
        guard picker.isHiddenOrHasHiddenAncestor, surface.hitTest(
            surface.convert(CGPoint(x: target.bounds.midX, y: target.bounds.midY), to: surface.superview)) !== picker
        else { throw Failure(reason: "Command menu did not cover the Project picker") }
        surface.commands.close()
        guard !picker.isHiddenOrHasHiddenAncestor, window.firstResponder === picker,
            picker.selectedID == selected
        else { throw Failure(reason: "Closing the command menu did not restore Project focus") }
        menu.performActionForItem(at: menu.index(of: planning))
        guard cell.accessibilityValue() as? String == "planning", home.label(.project) == "planning",
            surface.window?.firstResponder === surface.prompt
        else { throw Failure(reason: "Project selection did not update Home and return focus") }
        try choose(.machine, "Studio Mac")
        try choose(.model, "GPT-5.6 Terra")
        guard let effort = home.selected(.effort)?.id, surface.window?.firstResponder === surface.prompt
        else {
            throw Failure(reason: "Missing effort or prompt focus")
        }
        try clickComposerPadding(surface.promptScroll.frame, in: surface)
        guard surface.window?.firstResponder === surface.prompt else {
            throw Failure(reason: "Home prompt padding did not restore focus")
        }
        surface.prompt.insertText(prompt, replacementRange: surface.prompt.selectedRange())
        guard surface.prompt.string == prompt else { throw Failure(reason: "Task prompt missing") }
        try capture(surface, to: output.appendingPathComponent("nova-home.png"))
        try press("Send", in: surface)
        guard surface.projectTarget?.type == .disabled, !picker.isEnabled,
            picker.cell?.isAccessibilityEnabled() == false
        else { throw Failure(reason: "Project picker remained available while starting the Task") }
        try await wait("See the Task or refusal") {
            home.failure != nil || (client.selectedTask != nil && !client.isReading && client.messages != nil)
        }
        let rows = visible(in: surface, matching: [prompt])
        guard let task = client.selectedTask, let chat = task.chatID, let computer = task.computerID,
            let model = task.model, let first = rows.first, rows.count == 1,
            client.tabs.pages.map(\.destination) == [.home, .task(task.id)], client.tabs.active == 1,
            surface.buttons.contains(where: { $0.title == "Tab Home" }),
            client.messages?.first?.chatID == chat, surface.prompt.string.isEmpty,
            surface.scene.items.contains(where: {
                $0.type == .value && $0.title == "task" && surface.scene.text($0).hasPrefix(task.shortID)
            })
        else {
            throw Failure(reason: home.failure ?? "Task is missing its first visible message or identity")
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        let report = TaskReport(
            taskId: task.id, shortId: task.shortID, chatId: chat, messageId: first.id,
            prompt: first.content, sequence: first.sequence, projectId: task.projectID,
            computerId: computer, model: model, effort: effort)
        try JSONEncoder().encode(report).write(to: output.appendingPathComponent("nova.json"))
    }
}
