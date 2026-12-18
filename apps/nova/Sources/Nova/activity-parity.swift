import AppKit
import NovaClient

extension Parity {
    struct ActivityTurnRef: Codable, Equatable {
        let runID: String
        let summary: String
    }

    private struct ActivityRequest: Decodable {
        let captainID: String
        let captainName: String
        let turns: [ActivityTurnRef]
        let others: [ActivityTurnRef]
    }

    struct ActivityReport: Encodable {
        let captainID: String
        let filterLabel: String
        let filterValue: String
        let filterRole: String
        let unfiltered: [ActivityTurnRef]
        let filtered: [ActivityTurnRef]
        let reloaded: [ActivityTurnRef]
        let visibleEntries: [String]
        let entryLabel: String
        let opened: String
        let dialogLabel: String
        let detail: [ActivityDialog.Fact]
        let focusRestored: Bool
        let reads: Int
    }

    static func activity(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(ActivityRequest.self, from: data)
        let scene = surface.scene
        let sections = surface.client.sections
        let activity = sections.activity
        guard let window = surface.window, let first = request.turns.first else {
            throw Failure(reason: "Activity needs a window and at least one Captain turn")
        }
        func listed() -> [ActivityTurnRef] {
            (sections.rows ?? []).map { ActivityTurnRef(runID: $0.id, summary: $0.title) }
        }
        func values(_ name: String) -> [String] {
            scene.items.filter { $0.type == .value && $0.title == name }.map(scene.text)
        }

        guard let rail = surface.buttons.first(where: {
            scene.controls[$0.tag].action == .section && scene.controls[$0.tag].value == Section.activity.rawValue
        }) else { throw Failure(reason: "No Activity button in the rail") }
        try hit(rail, in: surface)
        let every = Set((request.turns + request.others).map(\.runID))
        try await wait("Open Activity with every Captain") {
            sections.current == .activity && activity.page?.captainID == nil
                && every.isSubset(of: Set(listed().map(\.runID)))
        }
        let unfiltered = listed().filter { every.contains($0.runID) }

        let picker = surface.captainFilter
        try await wait("Show the Captain filter") {
            !picker.isHiddenOrHasHiddenAncestor && picker.isEnabled
                && picker.indexOfItem(withRepresentedObject: request.captainID) >= 0
        }
        let center = CGPoint(x: picker.bounds.midX, y: picker.bounds.midY)
        guard picker.cell?.accessibilityRole() == .popUpButton,
            picker.cell?.accessibilityLabel() == "Filter by Captain",
            picker.titleOfSelectedItem == "All Captains", values("filter") == ["All Captains"],
            surface.hitTest(picker.convert(center, to: surface.superview)) === picker,
            window.makeFirstResponder(picker), window.firstResponder === picker,
            scene.focus == picker.identifier?.rawValue
        else { throw Failure(reason: "The Captain filter lacks its popup role, label, hit target or keyboard focus") }

        func narrowed() -> Bool {
            activity.page?.captainID == request.captainID
                && activity.page?.turns.allSatisfy { $0.agentID == request.captainID } == true
                && listed().filter { every.contains($0.runID) } == request.turns
        }
        let before = activity.reads
        picker.selectItem(at: picker.indexOfItem(withRepresentedObject: request.captainID))
        guard picker.sendAction(picker.action, to: picker.target) else {
            throw Failure(reason: "The Captain filter did not send its action")
        }
        try await wait("Narrow Activity to \(request.captainName)") {
            activity.reads > before && narrowed()
        }
        let filtered = listed().filter { every.contains($0.runID) }
        guard values("filter") == [request.captainName], picker.titleOfSelectedItem == request.captainName,
            window.firstResponder === picker
        else { throw Failure(reason: "The filter lost its Captain or keyboard focus") }
        try snapshot(surface, [], output.appendingPathComponent("nova-filtered.png"))

        let reloads = activity.reads
        guard window.firstResponder?.tryToPerform(#selector(Surface.reload), with: nil) == true else {
            throw Failure(reason: "Reload did not reach the surface")
        }
        try await wait("Reload the narrowed Activity") {
            activity.reads > reloads && narrowed()
        }
        let reloaded = listed().filter { every.contains($0.runID) }
        guard values("filter") == [request.captainName], picker.titleOfSelectedItem == request.captainName,
            window.firstResponder === picker, Set(listed().map(\.runID)).count == listed().count
        else { throw Failure(reason: "Reload dropped the Captain filter, focus or unique turns") }
        let visibleEntries = values("entry")

        guard let entry = surface.buttons.first(where: {
            scene.controls[$0.tag].action == .sectionEntry && $0.accessibilityLabel()?.hasPrefix(first.summary) == true
        }), let entryLabel = entry.accessibilityLabel(), entryLabel.contains(request.captainName)
        else { throw Failure(reason: "No entry named \(first.summary) for \(request.captainName)") }
        guard window.makeFirstResponder(entry) else { throw Failure(reason: "Could not focus the turn entry") }
        try hit(entry, in: surface)
        try await wait("Open the turn detail") { (surface.activeDialog as? ActivityDialog)?.runID == first.runID }
        guard let dialog = surface.activeDialog as? ActivityDialog, dialog.runID == first.runID,
            window.firstResponder === dialog.done, dialog.accessibilitySubrole() == .dialog,
            dialog.accessibilityLabel() == first.summary, picker.isHidden,
            dialog.facts.first(where: { $0.name == "Captain" })?.value == request.captainName
        else { throw Failure(reason: "The turn detail did not open with its Captain and focus") }
        try snapshot(surface, [dialog], output.appendingPathComponent("nova.png"))

        try chatKey(dialog.done, 53)
        guard surface.activeDialog == nil, window.firstResponder === entry, !picker.isHidden else {
            throw Failure(reason: "Escape did not close the detail and return focus to its entry")
        }
        return ActivityReport(
            captainID: request.captainID, filterLabel: picker.cell?.accessibilityLabel() ?? "",
            filterValue: picker.titleOfSelectedItem ?? "", filterRole: picker.cell?.accessibilityRole()?.rawValue ?? "",
            unfiltered: unfiltered, filtered: filtered, reloaded: reloaded, visibleEntries: visibleEntries,
            entryLabel: entryLabel, opened: dialog.runID, dialogLabel: dialog.accessibilityLabel() ?? "",
            detail: dialog.facts, focusRestored: true, reads: activity.reads)
    }

    private static func snapshot(_ surface: Surface, _ overlays: [NSView], _ url: URL) throws {
        try surface.renderer.snapshot(surface.scene, time: surface.time, overlays: overlays).write(to: url)
    }
}
