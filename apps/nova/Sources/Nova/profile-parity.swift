import AppKit
import HausModels
import NovaClient

extension Parity {
    private struct CaptainRequest: Decodable {
        let displayName, description, projectId, projectName, computerId, computerName, modelId, modelLabel: String
    }

    struct CaptainReport: Encodable {
        let agentId, captainChatId, displayName, handle, description: String
        let homeProjectId, computerId, runtimeId, modelId, reasoningEffort: String
        let keyboard, covered, reopened: Bool
    }

    static func profile(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(CaptainRequest.self, from: data)
        let client = surface.client
        guard let window = surface.window, client.connection == .live, client.selected?.isAll == true else {
            throw Failure(reason: "New Captain must start live from #all")
        }
        let (newButton, first) = try openNewCaptain(surface)
        guard first.isAccessibilityElement(), first.accessibilityLabel() == "New Captain",
            first.accessibilitySubrole() == .dialog, first.isAccessibilityModal(),
            surface.accessibilityChildren()?.contains(where: { $0 as AnyObject === first }) == true
        else { throw Failure(reason: "New Captain is not exposed as a labeled modal dialog") }
        let covered = try verifyCovered(first, newButton: newButton, in: surface)
        try fieldEditor(first.nameField, in: window).doCommand(by: #selector(NSResponder.cancelOperation(_:)))
        guard surface.newCaptainPanel == nil, window.firstResponder === newButton else {
            throw Failure(reason: "Escape did not dismiss New Captain and return focus to New")
        }

        let (_, panel) = try openNewCaptain(surface)
        let draft = panel.draft
        try await wait("Load Projects, machines and models") { draft.ready }
        guard !panel.create.isEnabled, !draft.canCreate else { throw Failure(reason: "Create enabled without a name") }
        let name = try fieldEditor(panel.nameField, in: window)
        name.insertText(request.displayName, replacementRange: name.selectedRange())
        guard draft.name == request.displayName, panel.handleLabel.stringValue == "@" + draft.handle,
            ParticipantHandle.isValid(draft.handle)
        else { throw Failure(reason: "Name did not derive a valid handle") }
        name.doCommand(by: #selector(NSResponder.insertTab(_:)))
        let about = try fieldEditor(panel.aboutField, in: window)
        about.insertText(request.description, replacementRange: about.selectedRange())
        about.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        guard surface.newCaptainPanel === panel, !draft.creating, !panel.create.isEnabled,
            panel.project.titleOfSelectedItem == "Choose a Project"
        else { throw Failure(reason: "Return created a Captain without a Project") }

        try choose(panel.project, label: "Project", title: request.projectName) { $0 as? String == request.projectId }
        try choose(panel.machine, label: "Machine", title: request.computerName) { $0 as? String == request.computerId }
        guard panel.model.menu?.items.contains(where: \.isSectionHeader) == true else {
            throw Failure(reason: "Models are not grouped by runtime")
        }
        try choose(panel.model, label: "Model", title: request.modelLabel) { ($0 as? [String])?.last == request.modelId }
        guard draft.projectID == request.projectId, draft.machineID == request.computerId,
            draft.model?.model.id == request.modelId, let model = draft.model, let effort = draft.effort,
            panel.effort.titleOfSelectedItem == effort.rawValue.capitalized,
            panel.create.isEnabled, draft.canCreate
        else { throw Failure(reason: "Choices did not commit to the New Captain draft") }
        try snapshot(panel.card, to: output.appendingPathComponent("nova-form.png"))
        panel.layoutSubtreeIfNeeded()
        try hit(panel.create, in: surface)
        guard draft.creating || surface.newCaptainPanel == nil, !panel.nameField.isEnabled || surface.newCaptainPanel == nil else {
            throw Failure(reason: "Create Captain did not start")
        }
        try await wait("Open the new Captain") {
            surface.newCaptainPanel == nil && client.selected?.captainID != nil
                && client.sidebar.agents.contains { $0.id == client.selected?.captainID }
                && client.selected?.peerAgentDisplayName == request.displayName
        }
        guard let chat = client.selected, let agentID = chat.captainID,
            let agent = client.sidebar.agents.first(where: { $0.id == agentID }), agent.captainChatID == chat.id,
            agent.desiredRuntimeID == model.runtimeID, agent.desiredModelID == request.modelId,
            agent.computerID == request.computerId
        else { throw Failure(reason: draft.failure ?? "The created Captain is missing or misconfigured") }

        try await wait("Show the created Captain’s profile") {
            surface.openCaptainProfile?.profile?.agentID == agentID
        }
        guard let created = surface.openCaptainProfile else { throw Failure(reason: "Missing profile") }
        try hit(created.done, in: surface)
        try press("#all", in: surface)
        try await wait("Show the new Captain in the sidebar after returning to #all") {
            client.selected?.isAll == true && (try? target(request.displayName, in: surface)) != nil
        }
        try press(request.displayName, in: surface)
        try await wait("Reopen the Captain from the sidebar") { client.selected?.id == chat.id && !client.isReading }
        guard let row = surface.buttons.first(where: { surface.sidebarRow($0)?.chat?.captainID == agentID }),
              let menu = surface.sidebarMenu(row), let item = menu.item(withTitle: "Profile")
        else { throw Failure(reason: "Missing Profile action") }
        menu.performActionForItem(at: menu.index(of: item))
        try await wait("Read the saved Captain’s Project and model") {
            guard let profile = surface.openCaptainProfile?.profile else { return false }
            return profile.agentID == agentID && profile.name == request.displayName
                && profile.project == request.projectName && profile.machine?.name == request.computerName
                && profile.model == request.modelLabel
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        return CaptainReport(
            agentId: agent.id, captainChatId: chat.id, displayName: agent.displayName, handle: agent.handle,
            description: agent.description ?? "", homeProjectId: request.projectId, computerId: agent.computerID,
            runtimeId: agent.desiredRuntimeID, modelId: agent.desiredModelID,
            reasoningEffort: (agent.desiredReasoningEffort ?? effort).rawValue,
            keyboard: true, covered: covered, reopened: true)
    }

    private static func openNewCaptain(_ surface: Surface) throws -> (TargetButton, NewCaptainPanel) {
        guard let button = surface.buttons.first(where: { surface.scene.controls[$0.tag].action == .newMenu }),
            surface.hitTest(button.convert(CGPoint(x: button.bounds.midX, y: button.bounds.midY), to: surface.superview)) === button,
            surface.window?.makeFirstResponder(button) == true,
            let menu = surface.newTaskMenu(button), let item = menu.item(withTitle: "New Captain"), item.isEnabled
        else { throw Failure(reason: "The New menu does not offer New Captain") }
        menu.performActionForItem(at: menu.index(of: item))
        guard let panel = surface.newCaptainPanel, let window = surface.window,
            window.firstResponder === panel.nameField.currentEditor()
        else { throw Failure(reason: "New Captain did not open with Name focused") }
        return (button, panel)
    }

    private static func verifyCovered(_ panel: NewCaptainPanel, newButton: TargetButton, in surface: Surface) throws -> Bool {
        let point = newButton.convert(CGPoint(x: newButton.bounds.midX, y: newButton.bounds.midY), to: surface.superview)
        guard surface.hitTest(point) === panel, surface.newTaskMenu(newButton) == nil,
            surface.projectPicker.isHiddenOrHasHiddenAncestor || !surface.projectPicker.isEnabled
        else { throw Failure(reason: "New Captain left the window behind it interactive") }
        var view: NSView? = panel.nameField
        var seen: [NSView] = []
        while let next = view?.nextKeyView, !seen.contains(where: { $0 === next }) {
            guard next.isDescendant(of: panel) else { throw Failure(reason: "Tab leaves the New Captain dialog") }
            seen.append(next)
            view = next
        }
        guard seen.count == 8, seen.last === panel.nameField else { throw Failure(reason: "Incomplete New Captain tab loop") }
        return true
    }

    private static func fieldEditor(_ field: NSTextField, in window: NSWindow) throws -> NSTextView {
        guard let editor = field.currentEditor() as? NSTextView, window.firstResponder === editor else {
            throw Failure(reason: "\(field.accessibilityLabel() ?? "Field") is not focused")
        }
        return editor
    }

    private static func choose(_ popup: NSPopUpButton, label: String, title: String, matches: (Any?) -> Bool) throws {
        guard popup.isEnabled, !popup.isHiddenOrHasHiddenAncestor, let cell = popup.cell,
            cell.accessibilityRole() == .popUpButton, cell.accessibilityLabel() == label, let menu = popup.menu,
            let index = menu.items.firstIndex(where: { $0.title == title && $0.isEnabled && matches($0.representedObject) })
        else { throw Failure(reason: "\(label) does not offer \(title)") }
        menu.performActionForItem(at: index)
        guard popup.titleOfSelectedItem == title, cell.accessibilityValue() as? String == title else {
            throw Failure(reason: "\(label) did not commit \(title)")
        }
    }

    private static func snapshot(_ view: NSView, to url: URL) throws {
        view.layoutSubtreeIfNeeded()
        guard let rep = view.bitmapImageRepForCachingDisplay(in: view.bounds) else {
            throw Failure(reason: "Could not capture New Captain")
        }
        view.cacheDisplay(in: view.bounds, to: rep)
        guard let png = rep.representation(using: .png, properties: [:]) else {
            throw Failure(reason: "Could not encode New Captain")
        }
        try png.write(to: url)
    }
}
