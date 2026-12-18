import AppKit
import NovaClient

extension Parity {
    private struct DriveRequest: Decodable {
        let root, folder, target, menuFile: String
        let dropped, moved: [String]
    }

    struct DriveReport: Encodable {
        let dialogLabel, tableLabel, trail: String
        let initial, uploaded, selected, toggled, menu: [String]
        let menuTitle, status: String
        let dropOperation: String
        let remaining, destination: [String]
        let tabStayedInDialog, escapeRestoredFocus: Bool
    }

    static func drive(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(DriveRequest.self, from: data)
        guard let window = surface.window, window.makeFirstResponder(surface.editor) else {
            throw Failure(reason: "Could not focus the composer before opening Drive")
        }
        surface.openDrive(path: request.root)
        guard let dialog = surface.activeDialog as? DriveDialog, window.firstResponder === dialog.table,
            surface.accessibilityChildren()?.first as? DriveDialog === dialog
        else { throw Failure(reason: "Drive did not open as the only accessible dialog with the list focused") }
        let table = dialog.table
        let names = { dialog.rows.map(\.name) }
        func row(_ name: String) throws -> Int {
            guard let index = dialog.rows.firstIndex(where: { $0.name == name }) else {
                throw Failure(reason: "Missing \(name) in \(dialog.folder)")
            }
            return index
        }
        func settle(_ goal: String, _ done: @escaping () -> Bool) async throws {
            try await wait(goal) { dialog.loaded && !dialog.busy && done() }
        }
        let folderName = String(request.folder.split(separator: "/").last ?? "")
        try await settle("List the Drive root") { names().contains(folderName) }
        try driveSelect(table, row: try row(folderName))
        try driveKey(table, 36, "\r")
        try await settle("Open the journey folder") { dialog.folder == request.folder }
        let initial = names()

        let staging = FileManager.default.temporaryDirectory
            .appending(path: "HausNovaDrive-" + UUID().uuidString, directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: staging, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: staging) }
        let files = try request.dropped.map { name in
            let url = staging.appending(path: name, directoryHint: .notDirectory)
            try Data("Dropped from Finder: \(name)\n".utf8).write(to: url)
            return url as NSURL
        }
        let finder = NSPasteboard.withUniqueName()
        defer { finder.releaseGlobally() }
        finder.clearContents()
        guard finder.writeObjects(files) else { throw Failure(reason: "Could not stage Finder files") }
        let dropOperation = try driveDrop(finder, on: table, row: try row(request.menuFile), mask: .copy)
        guard dialog.busy else { throw Failure(reason: "The Finder drop did not start an upload") }
        try await settle("Upload the dropped files") {
            let listed = names()
            return request.dropped.allSatisfy { listed.contains($0) }
        }
        let uploaded = names()
        let status = dialog.status.stringValue

        let first = try row(request.moved[0])
        try driveSelect(table, row: first)
        try driveKey(table, 125, "\u{F701}", flags: [.shift, .numericPad, .function])
        let extra = try row(request.dropped[0])
        try driveSelect(table, row: extra, toggle: true)
        let selected = dialog.selectedRows.map(\.name)
        try driveSelect(table, row: extra, toggle: true)
        let toggled = dialog.selectedRows.map(\.name)
        guard toggled == request.moved, table.accessibilitySelectedRows()?.count == request.moved.count,
            dialog.count.stringValue == "\(request.moved.count) selected"
        else { throw Failure(reason: "Selection after Shift-Down and row toggle: \(toggled)") }

        let menuRow = try row(request.menuFile)
        let menu = try driveMenu(table, row: menuRow)
        guard menu.items.allSatisfy({ $0.target === dialog && $0.action.map(dialog.responds(to:)) == true }),
            dialog.selectedRows.map(\.name) == request.moved
        else { throw Failure(reason: "Context menu actions or selection changed") }

        let source = NSPasteboard.withUniqueName()
        defer { source.releaseGlobally() }
        source.clearContents()
        let writers = table.selectedRowIndexes.compactMap { dialog.tableView(table, pasteboardWriterForRow: $0) }
        guard writers.count == request.moved.count, source.writeObjects(writers) else {
            throw Failure(reason: "The selected rows did not drag together")
        }
        _ = try driveDrop(source, on: table, row: try row(request.target), mask: .move)
        try await settle("Move the selection into \(request.target)") {
            let listed = names()
            return !request.moved.contains { listed.contains($0) }
        }
        let moveStatus = dialog.status.stringValue
        guard moveStatus == "Moved \(request.moved.count) files to \(request.target)." else {
            throw Failure(reason: "Move status: \(moveStatus)")
        }
        let remaining = names()

        try driveSelect(table, row: try row(request.target))
        try driveKey(table, 125, "\u{F701}", flags: [.command, .numericPad, .function])
        try await settle("Open \(request.target)") { dialog.folder == request.folder + "/" + request.target }
        let destination = names()
        try driveKey(table, 126, "\u{F700}", flags: [.command, .numericPad, .function])
        try await settle("Return to the journey folder") { dialog.folder == request.folder }

        var stops: [NSResponder] = []
        for _ in 0..<6 {
            window.selectNextKeyView(nil)
            if let responder = window.firstResponder { stops.append(responder) }
        }
        let tabStayed = stops.count == 6 && stops.allSatisfy { ($0 as? NSView)?.isDescendant(of: dialog) == true }
            && stops.contains { $0 === table } && stops.contains { $0 === dialog.closeButton }
        guard window.makeFirstResponder(table) else { throw Failure(reason: "Could not refocus the list") }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        let trail = dialog.trail
        try driveKey(table, 53, "\u{1b}")
        let restored = surface.activeDialog == nil && window.firstResponder === surface.editor
        return DriveReport(
            dialogLabel: dialog.accessibilityLabel() ?? "", tableLabel: table.accessibilityLabel() ?? "",
            trail: trail, initial: initial, uploaded: uploaded, selected: selected, toggled: toggled,
            menu: menu.items.map(\.title), menuTitle: menu.title, status: status,
            dropOperation: dropOperation, remaining: remaining, destination: destination,
            tabStayedInDialog: tabStayed, escapeRestoredFocus: restored)
    }

    private static func driveKey(
        _ view: NSView, _ code: UInt16, _ characters: String, flags: NSEvent.ModifierFlags = []
    ) throws {
        guard let window = view.window, window.firstResponder === view,
            let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: flags,
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
                characters: characters, charactersIgnoringModifiers: characters, isARepeat: false, keyCode: code)
        else { throw Failure(reason: "Missing keyboard target for key \(code)") }
        view.keyDown(with: event)
    }

    /// The offscreen window cannot track a physical click. Hit-test the row and use AppKit selection.
    private static func driveSelect(_ table: DriveTable, row: Int, toggle: Bool = false) throws {
        let point = try drivePoint(table, row: row)
        guard table.row(at: table.convert(point, from: nil)) == row, table.window?.makeFirstResponder(table) == true
        else { throw Failure(reason: "Could not reach Drive row \(row)") }
        if toggle && table.isRowSelected(row) {
            table.deselectRow(row)
        } else {
            table.selectRowIndexes(IndexSet(integer: row), byExtendingSelection: toggle)
        }
    }

    private static func driveMenu(_ table: DriveTable, row: Int) throws -> NSMenu {
        let point = try drivePoint(table, row: row)
        guard let window = table.window,
            let event = NSEvent.mouseEvent(with: .rightMouseDown, location: point, modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, eventNumber: 0, clickCount: 1, pressure: 1),
            let menu = table.menu(for: event), table.clickedRow == row
        else { throw Failure(reason: "No context menu for row \(row)") }
        menu.delegate?.menuNeedsUpdate?(menu)
        return menu
    }

    private static func drivePoint(_ table: DriveTable, row: Int) throws -> CGPoint {
        table.scrollRowToVisible(row)
        let rect = table.rect(ofRow: row)
        let point = table.convert(CGPoint(x: rect.minX + 60, y: rect.midY), to: nil)
        guard let content = table.window?.contentView,
            let parent = content.superview, let hit = content.hitTest(parent.convert(point, from: nil)),
            hit === table || hit.isDescendant(of: table)
        else { throw Failure(reason: "Row \(row) is covered") }
        return point
    }

    /// Exercise the same pasteboard acceptance as the table delegate without a system drag.
    private static func driveDrop(
        _ pasteboard: NSPasteboard, on table: DriveTable, row: Int, mask: NSDragOperation
    ) throws -> String {
        _ = try drivePoint(table, row: row)
        guard table.dialog?.accept(pasteboard, row: row, operation: .on) == mask else {
            throw Failure(reason: "The Drive list refused the drop on row \(row)")
        }
        return mask == .move ? "move" : "copy"
    }
}
