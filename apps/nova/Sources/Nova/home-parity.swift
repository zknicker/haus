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
        let project = surface.projectPicker
        let machine = surface.machinePicker
        let pickers: [(Home.Picker, KitPicker)] = [(.project, project), (.machine, machine)]
        var enabledWhileUnavailable = Set<Home.Picker>()
        try await wait("Load Home") {
            for (choice, picker) in pickers {
                if let target = surface.homePickerTarget(choice), home.options(choice).isEmpty,
                    target.type != .disabled || picker.isEnabled {
                    enabledWhileUnavailable.insert(choice)
                }
            }
            return client.connection == .live && client.destination == .home && home.ready
                && surface.window != nil
                && !surface.prompt.isHiddenOrHasHiddenAncestor
        }
        guard enabledWhileUnavailable.isEmpty, let window = surface.window else {
            throw Failure(reason: "Home popup enabled before loading or missing a window")
        }

        func reach(_ choice: Home.Picker, picker: KitPicker) throws -> CGPoint {
            let label = choice.title
            guard let target = surface.homePickerTarget(choice), target.type == .target,
                let cell = picker.cell, picker.isEnabled, cell.isAccessibilityEnabled(),
                cell.accessibilityRole() == .popUpButton, cell.accessibilityLabel() == label,
                cell.accessibilityValue() as? String == home.label(choice),
                picker.selectedID == home.selected(choice)?.id,
                !surface.buttons.contains(where: { surface.scene.controls[$0.tag].homePicker == choice })
            else { throw Failure(reason: "Missing, duplicated or incorrectly labeled \(label) popup") }
            let point = surface.convert(CGPoint(x: target.bounds.midX, y: target.bounds.midY), to: surface.superview)
            guard surface.hitTest(point) === picker else { throw Failure(reason: "Unreachable \(label) popup") }
            return point
        }

        func tab(_ from: NSView, to expected: NSView, backwards: Bool = false) throws {
            try chatKey(from, 48, flags: backwards ? .shift : [])
            guard window.firstResponder === expected else {
                let label = (expected as? KitPicker)?.cell?.accessibilityLabel() ?? expected.accessibilityLabel()
                throw Failure(reason: "Home traversal did not focus \(label ?? "the expected control")")
            }
        }

        func choose(_ name: String, for choice: Home.Picker, picker: KitPicker, focus: NSView) throws -> String {
            _ = try reach(choice, picker: picker)
            guard let cell = picker.cell, let menu = picker.menu,
                let item = menu.item(withTitle: name), item.isEnabled, item.state == .off,
                let id = item.representedObject as? String, id != picker.selectedID
            else {
                throw Failure(reason: "Expected a different \(choice.title) in \(home.options(choice))")
            }
            menu.performActionForItem(at: menu.index(of: item))
            guard picker.cell === cell, cell.accessibilityValue() as? String == name,
                picker.selectedID == id, home.selected(choice)?.id == id, window.firstResponder === focus
            else { throw Failure(reason: "\(choice.title) did not commit \(name) with the expected focus") }
            return id
        }

        let projectPoint = try reach(.project, picker: project)
        let machinePoint = try reach(.machine, picker: machine)
        let model = try target("Model · " + home.label(.model), in: surface)
        guard window.makeFirstResponder(project), window.firstResponder === project else {
            throw Failure(reason: "Project did not accept focus")
        }
        try tab(project, to: surface.prompt)
        try tab(surface.prompt, to: machine)
        try tab(machine, to: model)
        try tab(model, to: machine, backwards: true)
        try tab(machine, to: surface.prompt, backwards: true)
        try tab(surface.prompt, to: project, backwards: true)

        let selected = pickers.map { $0.1.selectedID }
        for (_, picker) in pickers {
            guard window.makeFirstResponder(picker) else { throw Failure(reason: "Could not focus Home popup") }
            surface.showCommands()
            guard project.isHiddenOrHasHiddenAncestor, machine.isHiddenOrHasHiddenAncestor,
                project.cell?.isAccessibilityEnabled() == false, machine.cell?.isAccessibilityEnabled() == false,
                surface.hitTest(projectPoint) !== project, surface.hitTest(machinePoint) !== machine
            else { throw Failure(reason: "Command menu did not cover the Home popups") }
            surface.commands.close()
            guard !project.isHiddenOrHasHiddenAncestor, !machine.isHiddenOrHasHiddenAncestor,
                window.firstResponder === picker, pickers.map({ $0.1.selectedID }) == selected
            else { throw Failure(reason: "Closing the command menu did not restore Home popup focus") }
        }

        guard window.makeFirstResponder(project) else { throw Failure(reason: "Could not focus Project") }
        let projectID = try choose("planning", for: .project, picker: project, focus: surface.prompt)
        try tab(surface.prompt, to: machine)
        let machineID = try choose("Studio Mac", for: .machine, picker: machine, focus: machine)
        let modelOption = "GPT-5.6 Terra"
        let modelButton = try target("Model · " + home.label(.model), in: surface)
        try tab(machine, to: modelButton)
        let modelPoint = surface.convert(CGPoint(x: modelButton.frame.midX, y: modelButton.frame.midY), to: surface.superview)
        func openModels() throws -> (KitSearchList, NSTextView) {
            modelButton.performClick(nil)
            guard let list = surface.modelList, let editor = list.search?.field.currentEditor() as? NSTextView,
                window.firstResponder === editor, surface.hitTest(modelPoint) === surface
            else { throw Failure(reason: "Model picker did not open with search focus") }
            return (list, editor)
        }
        var (list, editor) = try openModels()
        guard let modelRows = list.accessibility?.element.accessibilityChildren() as? [NSAccessibilityElement],
            modelRows.contains(where: { $0.accessibilityRole() == .row && $0.isAccessibilityEnabled() }),
            let slider = list.effort?.slider, slider.isAccessibilityEnabled()
        else { throw Failure(reason: "Missing model rows or effort slider") }
        try capture(surface, to: output.appendingPathComponent("nova-model.png"))
        guard let row = list.items.firstIndex(where: { $0.selected }) else {
            throw Failure(reason: "Missing selected model")
        }
        let bounds = list.surface.visibleRowBounds(row)
        let point = list.surface.convert(CGPoint(x: bounds.midX, y: bounds.midY), to: nil)
        for type in [NSEvent.EventType.leftMouseDown, .leftMouseUp] {
            guard let event = NSEvent.mouseEvent(with: type, location: point, modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, eventNumber: 0, clickCount: 1, pressure: 1)
            else { throw Failure(reason: "Missing model click") }
            guard let hit = surface.hitTest(surface.superview?.convert(point, from: nil) ?? point),
                hit === surface else { throw Failure(reason: "Model click hit a covered control") }
            if type == .leftMouseDown { hit.mouseDown(with: event) } else { hit.mouseUp(with: event) }
        }
        guard surface.modelList == nil else { throw Failure(reason: "Model did not commit on release") }
        guard window.firstResponder === modelButton else {
            throw Failure(reason: "Clicking the model row did not return to the trigger")
        }
        (list, editor) = try openModels()
        guard let previous = list.accessibility?.element.accessibilityChildren()?.compactMap({ $0 as? NSAccessibilityElement })
            .first(where: { $0.accessibilityRole() == .row && $0.isAccessibilityEnabled() })
        else { throw Failure(reason: "Missing selectable model") }
        editor.insertText("no such model", replacementRange: editor.selectedRange())
        editor.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        guard list.items.isEmpty, list.empty != nil, surface.modelList === list, !previous.accessibilityPerformPress() else {
            throw Failure(reason: "Model search kept stale choices or accepted Return with no match")
        }
        editor.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard surface.modelList === list, editor.string.isEmpty, !list.items.isEmpty else {
            throw Failure(reason: "First Escape did not clear the model search")
        }
        editor.doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard surface.modelList == nil, window.firstResponder === modelButton else {
            throw Failure(reason: "Second Escape did not dismiss the model picker and restore focus")
        }
        (list, editor) = try openModels()
        editor.insertText("terra", replacementRange: editor.selectedRange())
        editor.doCommand(by: #selector(NSResponder.moveDown(_:)))
        guard let first = list.items.first(where: \.available), first.title == modelOption, !first.selected,
            let chosen = home.options(.model).first(where: { $0.id == first.id })?.id
        else { throw Failure(reason: "Expected \(modelOption) in \(home.options(.model))") }
        editor.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        guard surface.modelList == nil, home.selected(.model)?.id == chosen,
            modelButton.title == "Model · " + modelOption,
            let effort = home.selected(.effort)?.id, window.firstResponder === modelButton
        else {
            throw Failure(reason: "Missing selected model, effort or prompt focus")
        }
        try clickComposerPadding(surface.promptScroll.frame, in: surface)
        guard window.firstResponder === surface.prompt else {
            throw Failure(reason: "Home prompt padding did not restore focus")
        }
        surface.prompt.insertText(prompt, replacementRange: surface.prompt.selectedRange())
        guard surface.prompt.string == prompt else { throw Failure(reason: "Task prompt missing") }
        try capture(surface, to: output.appendingPathComponent("nova-home.png"))
        try press("Send", in: surface)
        for (choice, picker) in pickers {
            guard surface.homePickerTarget(choice)?.type == .disabled, !picker.isEnabled,
                picker.cell?.isAccessibilityEnabled() == false
            else {
                throw Failure(reason: "\(choice.title) remained available while starting the Task")
            }
        }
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
        guard task.projectID == projectID, computer == machineID else {
            throw Failure(reason: "Task routing did not match the selected native popup IDs")
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        let report = TaskReport(
            taskId: task.id, shortId: task.shortID, chatId: chat, messageId: first.id,
            prompt: first.content, sequence: first.sequence, projectId: task.projectID,
            computerId: computer, model: model, effort: effort)
        try JSONEncoder().encode(report).write(to: output.appendingPathComponent("nova.json"))
    }
}
