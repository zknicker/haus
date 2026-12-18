import AppKit
import NovaClient

extension Parity {
    private struct RevisionsRequest: Decodable {
        let path, artifactID, olderID, newerID, olderText, newerText: String
    }

    struct RevisionsReport: Encodable {
        let dialogLabel, changesLabel, restoredID, status: String
        let before, after, keyLoop, removed, added: [String]
        let restoredNumber: Int
        let restoredMatchesOlder, keyboardSelection, escapeRestoredFocus, doneRestoredFocus, pageCovered: Bool
    }

    static func revisions(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(RevisionsRequest.self, from: data)
        let client = surface.client
        guard let window = surface.window, client.selected?.isAll == true, client.connection == .live else {
            throw Failure(reason: "Expected #all selected and live")
        }
        surface.focusComposer()
        guard let opener = window.firstResponder as? NSView, opener !== surface else {
            throw Failure(reason: "The composer did not take focus before opening the history")
        }

        var dialog = try await openRevisions(request.path, in: surface)
        let fileName = String(request.path.split(separator: "/").last ?? "")
        guard dialog.accessibilityRole() == .group, dialog.accessibilitySubrole() == .dialog,
            dialog.isAccessibilityModal(), dialog.accessibilityLabel() == "History of " + fileName,
            window.firstResponder === dialog.list, dialog.list.accessibilityLabel() == "Revisions"
        else { throw Failure(reason: "The history lacks its dialog role, label or initial focus") }
        let before = titles(dialog)
        guard before == ["Revision 2", "Revision 1"],
            dialog.history?.revisions.map(\.revisionID) == [request.newerID, request.olderID],
            dialog.history?.artifactID == request.artifactID,
            !dialog.restoreButton.isEnabled, dialog.compareButton.isEnabled
        else { throw Failure(reason: "Expected two revisions with the current one selected") }
        let outside = surface.convert(CGPoint(x: 4, y: 4), to: surface.superview)
        let pageCovered = surface.hitTest(outside) === dialog
        let loop = try keyLoop(in: dialog)

        guard dialog.list.nextKeyView === dialog.compareButton,
            dialog.compareButton.accessibilityLabel() == "Compare Revision 2 with Revision 1"
        else { throw Failure(reason: "Tab from the list does not reach Compare") }
        try hit(dialog.compareButton, in: surface)
        try await wait("Compare the two revisions") { !dialog.busy && !dialog.changes.lines.isEmpty }
        let changes = dialog.changes.lines
        let removed = changes.filter { $0.kind == .removed }.map(\.text)
        let added = changes.filter { $0.kind == .added }.map(\.text)
        let changesLabel = dialog.changes.text.accessibilityLabel() ?? ""
        guard removed.contains(request.olderText), added.contains(request.newerText),
            dialog.changes.text.string.contains("− " + request.olderText),
            dialog.changes.text.string.contains("+ " + request.newerText),
            changesLabel == "Changes from Revision 1 to Revision 2"
        else { throw Failure(reason: "The comparison does not show the older line removed and the newer added") }
        try capture(surface, to: output.appendingPathComponent("nova-compare.png"))

        guard window.makeFirstResponder(dialog.list) else { throw Failure(reason: "Could not refocus the list") }
        try key(125, NSDownArrowFunctionKey, on: dialog.list)
        let keyboardSelection = dialog.selected?.revisionID == request.olderID && !dialog.compareButton.isEnabled
            && dialog.restoreButton.isEnabled && dialog.restoreButton.accessibilityLabel() == "Restore Revision 1"
        guard keyboardSelection else { throw Failure(reason: "Down Arrow did not select the older revision") }
        try key(53, 0x1b, on: dialog.list)
        guard surface.activeDialog == nil, window.firstResponder === opener else {
            throw Failure(reason: "Escape did not close the history and return focus")
        }

        dialog = try await openRevisions(request.path, in: surface)
        try key(125, NSDownArrowFunctionKey, on: dialog.list)
        guard dialog.selected?.revisionID == request.olderID else { throw Failure(reason: "Reopened list lost arrow keys") }
        try hit(dialog.restoreButton, in: surface)
        try await wait("Restore the older revision") { !dialog.busy && dialog.history?.revisions.count == 3 }
        guard let restored = dialog.history?.current, let older = dialog.history?.revisions.last,
            dialog.selected == restored, window.firstResponder === dialog.list, !dialog.restoreButton.isEnabled
        else { throw Failure(reason: "Restore did not select the new current revision") }
        let status = dialog.status.isHidden ? "" : dialog.status.stringValue
        guard status == "Restored as revision 3", restored.number == 3 else {
            throw Failure(reason: "Restore did not announce the new revision")
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        try hit(dialog.doneButton, in: surface)
        guard surface.activeDialog == nil, window.firstResponder === opener else {
            throw Failure(reason: "Done did not return focus to the composer")
        }
        return RevisionsReport(
            dialogLabel: "History of " + fileName, changesLabel: changesLabel, restoredID: restored.revisionID,
            status: status, before: before, after: titles(dialog), keyLoop: loop, removed: removed, added: added,
            restoredNumber: restored.number,
            restoredMatchesOlder: restored.sha256 == older.sha256 && restored.size == older.size
                && older.revisionID == request.olderID,
            keyboardSelection: keyboardSelection, escapeRestoredFocus: true, doneRestoredFocus: true,
            pageCovered: pageCovered)
    }

    private static func openRevisions(_ path: String, in surface: Surface) async throws -> RevisionsDialog {
        surface.openRevisions(path: path)
        guard let dialog = surface.revisionsDialog else { throw Failure(reason: "The history did not open") }
        try await wait("Read the file history") { !dialog.busy && dialog.history != nil }
        guard dialog.status.isHidden else { throw Failure(reason: dialog.status.stringValue) }
        return dialog
    }

    private static func titles(_ dialog: RevisionsDialog) -> [String] {
        (0..<dialog.list.numberOfRows).compactMap {
            (dialog.list.view(atColumn: 0, row: $0, makeIfNecessary: true) as? NSTableCellView)?.textField?.stringValue
        }
    }

    /// Follows Tab from the list until it returns, requiring every stop inside the dialog.
    private static func keyLoop(in dialog: RevisionsDialog) throws -> [String] {
        var stops: [String] = []
        var view: NSView? = dialog.list
        repeat {
            guard let current = view, current.isDescendant(of: dialog), stops.count < 12 else {
                throw Failure(reason: "Tab left the file history")
            }
            stops.append(current.identifier?.rawValue ?? "")
            view = current.nextKeyView
        } while view !== dialog.list
        guard stops == dialog.keyLoop.map({ $0.identifier?.rawValue ?? "" }) else {
            throw Failure(reason: "Tab order does not match the history controls")
        }
        return stops
    }

    private static func key(_ code: UInt16, _ scalar: Int, on view: NSView) throws {
        let characters = UnicodeScalar(scalar).map { String(Character($0)) } ?? ""
        guard let window = view.window, window.firstResponder === view,
            let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: code == 53 ? [] : [.numericPad, .function],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
                characters: characters, charactersIgnoringModifiers: characters, isARepeat: false, keyCode: code)
        else { throw Failure(reason: "Missing keyboard target for \(code)") }
        view.keyDown(with: event)
    }
}
