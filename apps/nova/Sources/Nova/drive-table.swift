import AppKit
import NovaClient

extension NSPasteboard.PasteboardType {
    /// One Drive path per pasteboard item while rows drag inside the browser.
    static let drivePath = NSPasteboard.PasteboardType("chat.haus.nova.drive-path")
}

/// The Drive file list. Return or Command-Down opens a folder, Command-Up leaves it and
/// Escape closes the browser. Arrow keys, Shift and Command extend the selection as in Finder.
final class DriveTable: NSTableView {
    private(set) weak var dialog: DriveDialog?

    func install(in dialog: DriveDialog) {
        self.dialog = dialog
        for (id, title, width) in [("name", "Name", 400.0), ("detail", "Size", 110.0)] {
            let column = NSTableColumn(identifier: .init(id))
            column.title = title
            column.width = width
            column.resizingMask = id == "name" ? .autoresizingMask : []
            addTableColumn(column)
        }
        columnAutoresizingStyle = .firstColumnOnlyAutoresizingStyle
        style = .inset
        rowHeight = 28
        allowsMultipleSelection = true
        allowsEmptySelection = true
        dataSource = dialog
        delegate = dialog
        target = dialog
        doubleAction = #selector(DriveDialog.openClicked)
        identifier = .init("dialog.drive-files")
        setAccessibilityIdentifier("dialog.drive-files")
        setAccessibilityLabel("Drive")
        registerForDraggedTypes([.fileURL, .drivePath])
        setDraggingSourceOperationMask(.move, forLocal: true)
        setDraggingSourceOperationMask([], forLocal: false)
        let actions = NSMenu(title: "Actions")
        actions.delegate = dialog
        menu = actions
    }

    override func keyDown(with event: NSEvent) {
        let flags = event.modifierFlags.intersection([.command, .shift, .option, .control])
        let code = event.keyCode
        if flags.isEmpty && (code == 36 || code == 76) || flags == .command && code == 125 {
            dialog?.openSelection()
        } else if flags == .command && code == 126 {
            dialog?.goUp()
        } else if flags.isEmpty && code == 53 {
            dialog?.dismiss()
        } else {
            super.keyDown(with: event)
        }
    }
}

extension DriveDialog: NSTableViewDataSource, NSTableViewDelegate, NSMenuDelegate {
    enum Drop {
        case move([DriveRow], to: String)
        case upload([URL], into: String)
    }

    func numberOfRows(in tableView: NSTableView) -> Int { rows.count }

    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        guard let column = tableColumn, rows.indices.contains(row) else { return nil }
        let item = rows[row]
        let named = column.identifier.rawValue == "name"
        let cell = tableView.makeView(withIdentifier: column.identifier, owner: self) as? NSTableCellView
            ?? cellView(column, named: named)
        cell.textField?.stringValue = named ? item.name : item.detail
        cell.imageView?.image = NSImage(
            systemSymbolName: item.isFolder ? "folder" : "doc", accessibilityDescription: item.isFolder ? "Folder" : "File")
        return cell
    }

    func tableViewSelectionDidChange(_ notification: Notification) { refreshControls() }

    func tableView(_ tableView: NSTableView, pasteboardWriterForRow row: Int) -> (any NSPasteboardWriting)? {
        guard rows.indices.contains(row), !busy else { return nil }
        let item = NSPasteboardItem()
        item.setString(rows[row].path, forType: .drivePath)
        return item
    }

    func tableView(_ tableView: NSTableView, validateDrop info: any NSDraggingInfo, proposedRow row: Int,
        proposedDropOperation operation: NSTableView.DropOperation) -> NSDragOperation {
        guard !busy, let drop = drop(info.draggingPasteboard, row: row, operation: operation) else { return [] }
        switch drop {
        case .move: return .move
        case .upload(_, let target):
            if target == folder { tableView.setDropRow(-1, dropOperation: .on) }
            return .copy
        }
    }

    func tableView(_ tableView: NSTableView, acceptDrop info: any NSDraggingInfo, row: Int,
        dropOperation: NSTableView.DropOperation) -> Bool {
        accept(info.draggingPasteboard, row: row, operation: dropOperation) != []
    }

    func accept(_ pasteboard: NSPasteboard, row: Int, operation: NSTableView.DropOperation) -> NSDragOperation {
        guard !busy, let drop = drop(pasteboard, row: row, operation: operation) else { return [] }
        switch drop {
        case .move(let items, let target):
            move(items, to: target)
            return .move
        case .upload(let files, let target):
            upload(files, into: target)
            return .copy
        }
    }

    /// Rows dragged inside the browser move onto a folder row. Finder files upload into the
    /// folder they land on, or into the folder on screen.
    func drop(_ pasteboard: NSPasteboard, row: Int, operation: NSTableView.DropOperation) -> Drop? {
        let target = operation == .on && rows.indices.contains(row) && rows[row].isFolder ? rows[row] : nil
        let paths = pasteboard.pasteboardItems?.compactMap { $0.string(forType: .drivePath) } ?? []
        if !paths.isEmpty {
            guard let target, !paths.contains(target.path) else { return nil }
            let items = rows.filter { paths.contains($0.path) }
            return items.isEmpty ? nil : .move(items, to: target.path)
        }
        let files = pasteboard.readObjects(forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true])
            as? [URL] ?? []
        guard !files.isEmpty, files.allSatisfy({
            (try? $0.resourceValues(forKeys: [.isRegularFileKey]))?.isRegularFile == true
        }) else { return nil }
        return .upload(files, into: target?.path ?? folder)
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let index = table.clickedRow >= 0 ? table.clickedRow : table.selectedRow
        guard rows.indices.contains(index), !busy else { return }
        let row = rows[index]
        menu.title = "Actions for " + row.name
        let actions: [(String, Selector)] = row.isFolder
            ? [("Open", #selector(openFolder))]
            : [("Revisions…", #selector(showRevisions)), ("Sharing…", #selector(showSharing))]
        for (title, action) in actions {
            let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
            item.target = self
            item.representedObject = row.path
            item.setAccessibilityLabel(title + ", " + row.name)
            menu.addItem(item)
        }
    }

    @objc func openClicked() {
        if rows.indices.contains(table.clickedRow) { open(rows[table.clickedRow]) }
    }

    func openSelection() {
        let selection = selectedRows
        if selection.count == 1, let row = selection.first { open(row) }
    }

    @objc func openFolder(_ item: NSMenuItem) {
        if let row = rows.first(where: { $0.path == item.representedObject as? String }) { open(row) }
    }

    @objc func showRevisions(_ item: NSMenuItem) { handOff(item) { $0.openRevisions(path: $1) } }
    @objc func showSharing(_ item: NSMenuItem) { handOff(item) { $0.openSharing(path: $1) } }

    /// Revisions and Sharing are their own dialogs, so the browser closes before either opens.
    private func handOff(_ item: NSMenuItem, to next: (Surface, String) -> Void) {
        guard let path = item.representedObject as? String, let surface = host else { return }
        dismiss()
        next(surface, path)
    }

    private func cellView(_ column: NSTableColumn, named: Bool) -> NSTableCellView {
        let cell = NSTableCellView(frame: CGRect(x: 0, y: 0, width: column.width, height: 28))
        cell.identifier = column.identifier
        let text = NSTextField(labelWithString: "")
        text.lineBreakMode = .byTruncatingMiddle
        text.textColor = named ? .labelColor : .secondaryLabelColor
        text.frame = CGRect(x: named ? 28 : 4, y: 6, width: column.width - (named ? 32 : 8), height: 16)
        text.autoresizingMask = [.width]
        cell.addSubview(text)
        cell.textField = text
        if named {
            let icon = NSImageView(frame: CGRect(x: 4, y: 5, width: 18, height: 18))
            icon.contentTintColor = .secondaryLabelColor
            cell.addSubview(icon)
            cell.imageView = icon
        }
        return cell
    }
}
