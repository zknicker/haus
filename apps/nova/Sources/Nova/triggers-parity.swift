import AppKit
import HausModels
import NovaClient

extension Parity {
    private struct TriggersRequest: Decodable {
        let agentId, agentName, title, instruction: String
    }

    struct TriggersReport: Encodable {
        let agentId, triggerId, title, instruction, kind, status: String
        let fireIds: [String]
        let fireCount, listedBefore, listedAfter: Int
        let covered, keyboard, secretShown, testGatedWhenDisabled, focusReturned: Bool
    }

    static func triggers(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(TriggersRequest.self, from: data)
        let client = surface.client
        guard let window = surface.window, client.connection == .live, client.selected?.isAll == true,
            client.canManageTriggers
        else { throw Failure(reason: "Triggers must start live from #all as an Owner") }
        let panel = try await openTriggers(request.agentId, in: surface)
        guard panel.accessibilityLabel() == "Triggers", panel.accessibilitySubrole() == .dialog,
            panel.isAccessibilityModal(), window.firstResponder === panel.list,
            panel.heading.stringValue.hasSuffix(request.agentName),
            surface.hitTest(surface.convert(CGPoint(x: 2, y: 2), to: surface.superview)) === panel
        else { throw Failure(reason: "Triggers must open as a labeled modal dialog with its list focused") }
        try await wait("List the Captain’s Triggers") { panel.loaded && !panel.busy }
        let before = panel.rows.count

        try hit(panel.newTrigger, in: surface)
        guard panel.creating, !panel.create.isEnabled else { throw Failure(reason: "Create enabled without a name") }
        let name = try editor(panel.nameField, in: window)
        name.insertText(request.title, replacementRange: name.selectedRange())
        guard panel.create.isEnabled else { throw Failure(reason: "Naming the Trigger did not enable Create") }
        name.doCommand(by: #selector(NSResponder.insertTab(_:)))
        let instruction = try editor(panel.instructionField, in: window)
        instruction.insertText(request.instruction, replacementRange: instruction.selectedRange())
        instruction.doCommand(by: #selector(NSResponder.insertNewline(_:)))
        guard panel.busy else { throw Failure(reason: "Return did not submit the new Trigger") }
        try await wait("Create the webhook Trigger") {
            !panel.busy && !panel.creating && panel.selected?.title == request.title
        }
        guard let created = panel.selected, created.kind == "webhook", created.status == .armed,
            created.instruction == request.instruction, panel.minted?.trigger.id == created.id,
            panel.summary.stringValue.contains("Secret, shown once"), window.firstResponder === panel.list
        else { throw Failure(reason: "Trigger created with inconsistent detail, secret or focus: \(panel.minted != nil), \(panel.selected?.instruction == request.instruction), \(window.firstResponder === panel.list)") }
        try verifyLoop(panel)

        try await wait("Read the empty fire history") { panel.fires[created.id] != nil }
        try hit(panel.test, in: surface)
        try await wait("Record the test fire") {
            !panel.busy && panel.status.stringValue.hasPrefix("Test fire sent")
                && panel.fireList.numberOfRows > 0 && (panel.selected?.fireCount ?? 0) > 0
        }
        let fireIds = panel.shownFires.map(\.id)
        guard panel.fireList.accessibilityLabel() == "Fire history for " + request.title,
            let cell = panel.fireList.view(atColumn: 0, row: 0, makeIfNecessary: true),
            cell.accessibilityLabel()?.contains("application/json") == true
        else { throw Failure(reason: "Fire history rows are not labeled") }

        let armed = panel.armed
        guard window.makeFirstResponder(armed), armed.accessibilityLabel() == request.title + " armed",
            armed.state == .on, surface.hitTest(armed.convert(CGPoint(x: armed.bounds.midX, y: armed.bounds.midY),
                to: surface.superview)) === armed
        else { throw Failure(reason: "The Armed switch is unreachable or unlabeled") }
        armed.performClick(nil)
        try await wait("Disable the Trigger") { !panel.busy && panel.selected?.status == .disabled }
        guard armed.state == .off, !panel.test.isEnabled, window.firstResponder === armed
        else { throw Failure(reason: "Disabling did not gate the test fire or lost focus") }
        guard panel.list.view(atColumn: 0, row: panel.list.selectedRow, makeIfNecessary: true)?
                .accessibilityLabel() == request.title + ", Disabled"
        else { throw Failure(reason: "Updated Trigger row is missing the disabled label") }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        let listed = panel.rows.count
        try chatKey(armed, 53)
        guard surface.activeDialog == nil, let focus = window.firstResponder as? NSView, focus.isDescendant(of: surface)
        else { throw Failure(reason: "Escape did not close Triggers and return focus to the page") }
        return TriggersReport(
            agentId: request.agentId, triggerId: created.id, title: created.title,
            instruction: request.instruction, kind: created.kind, status: "disabled",
            fireIds: fireIds, fireCount: panel.selected?.fireCount ?? 0, listedBefore: before, listedAfter: listed,
            covered: true, keyboard: true, secretShown: true, testGatedWhenDisabled: true,
            focusReturned: true)
    }

    private static func openTriggers(_ agentID: String, in surface: Surface) async throws -> TriggersPanel {
        surface.showCaptainProfile(agentID: agentID)
        try await wait("Load the Captain’s profile") { surface.openCaptainProfile?.profile?.agentID == agentID }
        guard let profile = surface.openCaptainProfile,
            let button = profile.subviews.compactMap({ $0 as? NSButton }).first(where: { $0.title == "Triggers" })
                ?? descendants(of: profile).first(where: { $0.title == "Triggers" })
        else { throw Failure(reason: "The Captain profile does not offer Triggers") }
        try hit(button, in: surface)
        guard let panel = surface.openTriggers else { throw Failure(reason: "Triggers did not open") }
        return panel
    }

    private static func descendants(of view: NSView) -> [NSButton] {
        view.subviews.flatMap { ($0 as? NSButton).map { [$0] } ?? descendants(of: $0) }
    }

    private static func editor(_ field: NSTextField, in window: NSWindow) throws -> NSTextView {
        guard let editor = field.currentEditor() as? NSTextView, window.firstResponder === editor else {
            throw Failure(reason: "\(field.accessibilityLabel() ?? "Field") is not focused")
        }
        return editor
    }

    private static func verifyLoop(_ panel: TriggersPanel) throws {
        var view: NSView = panel.list
        var seen: [NSView] = []
        while let next = view.nextKeyView, !seen.contains(where: { $0 === next }) {
            guard next.isDescendant(of: panel) else { throw Failure(reason: "Tab leaves the Triggers dialog") }
            seen.append(next)
            view = next
        }
        let expected: [NSView] = [panel.armed, panel.test, panel.fireList, panel.newTrigger, panel.done, panel.list]
        guard seen.count == expected.count, zip(seen, expected).allSatisfy({ $0 === $1 }) else {
            throw Failure(reason: "Triggers tab order is incomplete")
        }
    }
}
