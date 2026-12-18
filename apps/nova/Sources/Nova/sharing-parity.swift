import AppKit
import NovaClient

extension Parity {
    private struct SharingRequest: Decodable {
        let artifactID, filename, path: String
    }

    struct SharingState: Encodable, Equatable {
        let access: String
        let link: String?
        let copyEnabled, disableEnabled: Bool
        enum CodingKeys: String, CodingKey { case access, link, copyEnabled, disableEnabled }

        func encode(to encoder: Encoder) throws {
            var container = encoder.container(keyedBy: CodingKeys.self)
            try container.encode(access, forKey: .access)
            try container.encode(link, forKey: .link)
            try container.encode(copyEnabled, forKey: .copyEnabled)
            try container.encode(disableEnabled, forKey: .disableEnabled)
        }
    }

    struct SharingReport: Encodable {
        let artifactID, dialogLabel, dialogRole, copiedURL, copiedNotice, disabledNotice: String
        let before, copied, reopened, revoked, reloaded: SharingState
        let pasteboardIsolated, keyLoopContained, escapeClosed, doneClosed, focusAfterRevoke: Bool
    }

    static func sharing(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(SharingRequest.self, from: data)
        guard let window = surface.window, surface.activeDialog == nil else {
            throw Failure(reason: "Expected #all with no dialog open")
        }
        let general = NSPasteboard.general.changeCount
        let board = NSPasteboard(name: .init("Haus Nova parity " + UUID().uuidString))
        defer { board.releaseGlobally() }

        let first = try await openSharing(request, in: surface, board: board)
        let before = sharingState(first)
        guard before == .init(access: "Private", link: nil, copyEnabled: true, disableEnabled: false),
            window.firstResponder === first.copyButton
        else { throw Failure(reason: "Expected a private file with Copy public link focused, got \(before)") }
        var seen: [NSResponder] = []
        for _ in 0..<3 {
            window.selectNextKeyView(nil)
            guard let next = window.firstResponder as? NSView, next.isDescendant(of: first.card) else {
                throw Failure(reason: "Tab left the sharing dialog")
            }
            seen.append(next)
        }
        guard seen.contains(where: { $0 === first.doneButton }), !seen.contains(where: { $0 === first.disableButton }),
            window.makeFirstResponder(first.copyButton)
        else { throw Failure(reason: "Tab must reach Done and skip the unavailable Disable button") }

        try hit(first.copyButton, in: surface)
        try await wait("Copy the public link") { !first.busy && first.sharing?.link != nil }
        let copied = sharingState(first)
        guard let url = copied.link, url.contains("/f/"), board.string(forType: .string) == url,
            copied.access == "Public link", copied.disableEnabled, !first.linkField.isHidden,
            first.status.stringValue == "Public link copied", window.firstResponder === first.copyButton
        else { throw Failure(reason: "Copy did not publish, copy and show the link: \(copied)") }
        let copiedNotice = first.status.stringValue

        try chatKey(first.copyButton, 53)
        guard surface.activeDialog == nil else { throw Failure(reason: "Escape did not close the sharing dialog") }

        let second = try await openSharing(request, in: surface, board: board)
        let reopened = sharingState(second)
        guard reopened == copied else { throw Failure(reason: "Reopening lost the public link: \(reopened)") }
        guard window.makeFirstResponder(second.disableButton) else {
            throw Failure(reason: "Disable public link did not take keyboard focus")
        }
        try hit(second.disableButton, in: surface)
        try await wait("Disable the public link") { !second.busy && second.sharing?.isPublic == false }
        let revoked = sharingState(second)
        guard revoked == before, second.linkField.isHidden, second.status.stringValue == "Public link disabled",
            board.string(forType: .string) == url
        else { throw Failure(reason: "Disable did not return the file to private: \(revoked)") }
        let focusAfterRevoke = window.firstResponder === second.copyButton
        let disabledNotice = second.status.stringValue
        try capture(surface, to: output.appendingPathComponent("nova.png"))

        try hit(second.doneButton, in: surface)
        guard surface.activeDialog == nil else { throw Failure(reason: "Done did not close the sharing dialog") }

        let third = try await openSharing(request, in: surface, board: board)
        let reloaded = sharingState(third)
        guard reloaded == before else { throw Failure(reason: "The Server still reports a public link: \(reloaded)") }
        try chatKey(third.copyButton, 53)
        guard surface.activeDialog == nil else { throw Failure(reason: "Escape did not close the reloaded dialog") }
        return SharingReport(
            artifactID: request.artifactID, dialogLabel: first.accessibilityLabel() ?? "",
            dialogRole: first.accessibilitySubrole()?.rawValue ?? "", copiedURL: url,
            copiedNotice: copiedNotice, disabledNotice: disabledNotice,
            before: before, copied: copied, reopened: reopened, revoked: revoked, reloaded: reloaded,
            pasteboardIsolated: NSPasteboard.general.changeCount == general, keyLoopContained: true, escapeClosed: true, doneClosed: true,
            focusAfterRevoke: focusAfterRevoke)
    }

    private static func openSharing(
        _ request: SharingRequest, in surface: Surface, board: NSPasteboard
    ) async throws -> SharingDialog {
        surface.openSharing(path: request.path)
        guard let dialog = surface.openSharingDialog, dialog.isAccessibilityModal(),
            dialog.accessibilitySubrole() == .dialog
        else { throw Failure(reason: "The sharing dialog did not open") }
        dialog.clipboard = { board }
        try await wait("Read the file's sharing") { !dialog.busy && dialog.sharing != nil }
        guard dialog.sharing?.artifactID == request.artifactID, dialog.sharing?.filename == request.filename,
            dialog.accessibilityLabel() == "Share “\(request.filename)”"
        else { throw Failure(reason: "The dialog opened another file") }
        return dialog
    }

    private static func sharingState(_ dialog: SharingDialog) -> SharingState {
        SharingState(
            access: dialog.access.stringValue, link: dialog.linkField.isHidden ? nil : dialog.linkField.stringValue,
            copyEnabled: dialog.copyButton.isEnabled, disableEnabled: dialog.disableButton.isEnabled)
    }
}
