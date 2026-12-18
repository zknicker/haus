import AppKit
import NovaClient

extension Parity {
    private struct SkillsRequest: Decodable {
        let agentId, otherAgentId, computerId, sourceId, skillName: String
    }

    struct SkillsReport: Encodable {
        let agentId, otherAgentId, sourceId, skillName, notice: String
        let before, after, other, offered: [String]
        let keyboard, accessible, focusReturned: Bool
    }

    static func skills(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(SkillsRequest.self, from: data)
        guard let window = surface.window, surface.client.connection == .live, surface.client.selected?.isAll == true else {
            throw Failure(reason: "Skills must start live from #all")
        }
        let (row, dialog) = try await openSkills(request.agentId, computerID: request.computerId, in: surface)
        let before = dialog.listedNames
        guard !before.contains(request.skillName), dialog.canEdit else {
            throw Failure(reason: "The Captain already has the skill or the Owner cannot add one")
        }
        let accessible = try verifyAccessible(dialog, in: surface)
        let keyboard = try verifyTabLoop(dialog)
        let offered = dialog.source.itemArray.map(\.title)
        guard let menu = dialog.source.menu,
            let index = menu.items.firstIndex(where: { $0.representedObject as? String == request.sourceId && $0.isEnabled }),
            window.makeFirstResponder(dialog.source)
        else { throw Failure(reason: "Skill to add does not offer the Computer's skill") }
        menu.performActionForItem(at: index)
        let title = CaptainSkills.title(request.skillName)
        guard dialog.source.titleOfSelectedItem == title, dialog.source.cell?.accessibilityValue() as? String == title else {
            throw Failure(reason: "Skill to add did not commit \(title)")
        }
        dialog.layoutSubtreeIfNeeded()
        try hit(dialog.add, in: surface)
        guard dialog.importing?.id == request.sourceId, !dialog.add.isEnabled, !dialog.source.isEnabled else {
            throw Failure(reason: "Add Skill did not start a single import")
        }
        try await wait("Show the imported skill in the Captain's list") {
            dialog.importing == nil && dialog.listedNames.contains(request.skillName)
        }
        let after = dialog.listedNames
        guard let added = after.firstIndex(of: request.skillName), dialog.list.selectedRow == added,
            window.firstResponder === dialog.list, dialog.status.stringValue.hasPrefix("Added " + title)
        else { throw Failure(reason: dialog.status.stringValue.isEmpty ? "Import did not settle on the new skill" : dialog.status.stringValue) }
        let notice = dialog.status.stringValue
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        let focusReturned = try close(dialog, returningTo: row, in: surface)

        let (_, other) = try await openSkills(request.otherAgentId, computerID: request.computerId, in: surface)
        let others = other.listedNames
        guard !others.contains(request.skillName),
            other.source.itemArray.contains(where: { $0.representedObject as? String == request.sourceId })
        else { throw Failure(reason: "The skill reached a Captain that was not selected") }
        _ = try close(other, returningTo: nil, in: surface)
        return SkillsReport(
            agentId: request.agentId, otherAgentId: request.otherAgentId, sourceId: request.sourceId,
            skillName: request.skillName, notice: notice, before: before, after: after, other: others,
            offered: offered, keyboard: keyboard, accessible: accessible, focusReturned: focusReturned)
    }

    private static func openSkills(_ agentID: String, computerID: String, in surface: Surface) async throws
        -> (TargetButton, CaptainSkillsDialog)
    {
        guard let window = surface.window,
            let row = surface.buttons.first(where: { surface.sidebarRow($0)?.chat?.captainID == agentID }),
            window.makeFirstResponder(row), let menu = surface.sidebarMenu(row), let item = menu.item(withTitle: "Profile")
        else { throw Failure(reason: "The sidebar does not offer this Captain's Profile") }
        menu.performActionForItem(at: menu.index(of: item))
        try await wait("Load the Captain profile") { surface.openCaptainProfile?.profile?.agentID == agentID }
        guard let profile = surface.openCaptainProfile,
            let button = descendants(of: profile).first(where: { $0.title == "Skills" })
        else { throw Failure(reason: "The Captain profile has no Skills button") }
        profile.layoutSubtreeIfNeeded()
        try hit(button, in: surface)
        guard let dialog = surface.openSkills, dialog.agentID == agentID, window.firstResponder === dialog.list else {
            throw Failure(reason: "Skills did not open with the list focused")
        }
        try await wait("Read the Captain's skills") { dialog.skills?.computerID == computerID }
        return (row, dialog)
    }

    private static func verifyAccessible(_ dialog: CaptainSkillsDialog, in surface: Surface) throws -> Bool {
        guard dialog.isAccessibilityElement(), dialog.accessibilityLabel() == "Skills",
            dialog.accessibilitySubrole() == .dialog, dialog.isAccessibilityModal(),
            surface.accessibilityChildren()?.contains(where: { $0 as AnyObject === dialog }) == true,
            let cell = dialog.source.cell, cell.accessibilityRole() == .popUpButton,
            cell.accessibilityLabel() == "Skill to add", dialog.add.accessibilityLabel() == "Add Skill",
            dialog.list.accessibilityLabel()?.hasSuffix("skills, \(dialog.listedNames.count)") == true
        else { throw Failure(reason: "Skills is not exposed as a labeled modal dialog") }
        let point = surface.convert(CGPoint(x: 4, y: 4), to: surface.superview)
        guard surface.hitTest(point) === dialog else { throw Failure(reason: "Skills left the window behind it interactive") }
        return true
    }

    private static func verifyTabLoop(_ dialog: CaptainSkillsDialog) throws -> Bool {
        var seen: [NSView] = []
        var view: NSView = dialog.list
        while let next = view.nextKeyView, !seen.contains(where: { $0 === next }) {
            guard next.isDescendant(of: dialog) else { throw Failure(reason: "Tab leaves the Skills dialog") }
            seen.append(next)
            view = next
        }
        let expected: [NSView] = [dialog.source, dialog.add, dialog.done, dialog.list]
        guard seen.count == expected.count, zip(seen, expected).allSatisfy({ $0 === $1 }) else {
            throw Failure(reason: "Incomplete Skills tab loop")
        }
        return true
    }

    private static func close(_ dialog: CaptainSkillsDialog, returningTo row: TargetButton?, in surface: Surface) throws -> Bool {
        guard let window = surface.window, window.makeFirstResponder(dialog.list) else {
            throw Failure(reason: "Could not focus the skills list")
        }
        try chatKey(dialog.list, 53)
        guard surface.activeDialog == nil else { throw Failure(reason: "Escape did not close Skills") }
        guard let row else { return true }
        let focused = window.firstResponder as? NSView
        guard focused === row || (focused?.identifier != nil && focused?.identifier == row.identifier) else {
            throw Failure(reason: "Closing Skills did not return focus to the Captain row")
        }
        return true
    }

    private static func descendants(of view: NSView) -> [NSButton] {
        var found: [NSButton] = []
        for child in view.subviews {
            if let button = child as? NSButton { found.append(button) }
            found += descendants(of: child)
        }
        return found
    }
}
