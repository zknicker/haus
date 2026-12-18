import AppKit
import NovaClient

extension Surface {
    /// Opens a Drive root folder such as `haus` in its own browser over the window.
    func openDrive(path: String) {
        guard activeDialog == nil, !path.isEmpty else { return }
        DriveDialog(root: path).open(in: self)
    }
}

/// Browses one Drive area. Files dropped from Finder upload into the folder on screen.
/// Selected rows drag together onto a folder, or move there from the Move to menu.
final class DriveDialog: SurfaceDialog {
    let root: String
    private(set) var folder: String
    private(set) var rows: [DriveRow] = []
    private(set) var writes = 0
    private(set) var loaded = false
    let table = DriveTable()
    let scroll = NSScrollView()
    let place = NSTextField(labelWithString: "")
    let count = NSTextField(labelWithString: "")
    let moveLabel = NSTextField(labelWithString: "Move to")
    let destinations = ClaimPopUp()
    private(set) var upButton: DriveButton!
    private(set) var moveButton: DriveButton!
    private(set) var closeButton: DriveButton!
    private var read: Task<Void, Never>?
    override var keyLoop: [NSView] { [upButton, table, destinations, moveButton, closeButton] }

    init(root: String) {
        self.root = root
        folder = root
        super.init(title: "Drive")
        cardSize = CGSize(width: 600, height: 440)
        setAccessibilityHelp("Drop files to upload them here. Drag selected items onto a folder to move them.")
        upButton = control("Enclosing folder", #selector(goUp), symbol: "chevron.left")
        upButton.keyEquivalent = "\u{F700}"
        upButton.keyEquivalentModifierMask = .command
        moveButton = control("Move", #selector(moveSelection))
        closeButton = control("Close", #selector(closeDialog))
        place.font = .systemFont(ofSize: NSFont.systemFontSize, weight: .medium)
        place.lineBreakMode = .byTruncatingHead
        for label in [count, moveLabel] { label.textColor = .secondaryLabelColor }
        destinations.identifier = .init("dialog.drive-destination")
        destinations.setAccessibilityIdentifier("dialog.drive-destination")
        destinations.setAccessibilityLabel(moveLabel.stringValue)
        destinations.setAccessibilityTitleUIElement(moveLabel)
        table.install(in: self)
        scroll.documentView = table
        scroll.hasVerticalScroller = true
        scroll.autohidesScrollers = true
        scroll.borderType = .noBorder
        scroll.drawsBackground = false
        for view in [place, scroll, count, moveLabel, destinations] as [NSView] { card.addSubview(view) }
        refreshControls()
    }

    required init?(coder: NSCoder) { nil }

    func open(in surface: Surface) {
        present(in: surface, focus: table)
        load()
    }

    var trail: String {
        let names = ["haus": "Haus", "projects": "Projects", "agents": "Captains"]
        let rest = folder.dropFirst(root.count).split(separator: "/").map(String.init)
        return ([names[root] ?? root] + rest).joined(separator: " › ")
    }

    var selectedRows: [DriveRow] { table.selectedRowIndexes.compactMap { rows.indices.contains($0) ? rows[$0] : nil } }

    /// Reads the folder on screen and keeps the selection on the paths that are still there.
    func load() {
        read?.cancel()
        let kept = Set(selectedRows.map(\.path))
        read = Task { [weak self, folder] in
            guard let client = self?.host?.client else { return }
            do {
                let latest = try await client.driveRows(in: folder)
                guard let self, !Task.isCancelled, self.folder == folder else { return }
                self.show(rows: latest, keeping: kept)
            } catch is CancellationError {
            } catch {
                guard let self, !Task.isCancelled else { return }
                self.show("Couldn’t read this folder. \(error.localizedDescription)")
            }
        }
    }

    func open(_ row: DriveRow) {
        guard row.isFolder, !busy else { return }
        enter(row.path)
    }

    @objc func goUp() {
        guard folder != root, !busy, let slash = folder.lastIndex(of: "/") else { return }
        enter(String(folder[..<slash]))
    }

    @objc func moveSelection() {
        guard let target = destinations.selectedItem?.representedObject as? String else { return }
        let items = selectedRows.filter { $0.path != target }
        guard !items.isEmpty else { return show("A folder can’t move into itself.") }
        move(items, to: target)
    }

    @objc func closeDialog() { dismiss() }

    func move(_ items: [DriveRow], to target: String) {
        guard !busy, !items.isEmpty, let client = host?.client else { return }
        begin(nil)
        let name = target.split(separator: "/").last.map(String.init) ?? target
        Task { [weak self] in
            do {
                let moved = try await client.driveMove(items, to: target)
                self?.finish(moved == 1 ? "Moved 1 file to \(name)." : "Moved \(moved) files to \(name).")
            } catch { self?.finish(error.localizedDescription) }
        }
    }

    func upload(_ files: [URL], into target: String) {
        guard !busy, !files.isEmpty, let client = host?.client else { return }
        begin(files.count == 1 ? "Uploading 1 file…" : "Uploading \(files.count) files…")
        Task { [weak self] in
            do {
                let paths = try await client.driveUpload(files, into: target)
                self?.finish(paths.count == 1 ? "Uploaded 1 file." : "Uploaded \(paths.count) files.")
            } catch { self?.finish(error.localizedDescription) }
        }
    }

    var busy: Bool { writes > 0 }

    func refreshControls() {
        let selection = selectedRows
        count.stringValue = selection.isEmpty ? "No selection" : "\(selection.count) selected"
        let current = destinations.selectedItem?.representedObject as? String
        destinations.removeAllItems()
        let parent = folder == root ? nil : folder.lastIndex(of: "/").map { String(folder[..<$0]) }
        if let parent { destinations.append("Enclosing folder", value: parent) }
        for row in rows where row.isFolder { destinations.append(row.name, value: row.path) }
        let match = destinations.itemArray.firstIndex { ($0.representedObject as? String) == current }
        destinations.selectItem(at: match ?? 0)
        let chosen = destinations.selectedItem?.representedObject as? String
        destinations.isEnabled = !busy && destinations.numberOfItems > 0
        moveButton.isEnabled = !busy && chosen != nil && !selection.isEmpty
        upButton.isEnabled = !busy && folder != root
        place.stringValue = trail
    }

    override func dismiss() {
        read?.cancel()
        super.dismiss()
    }

    override func layout() {
        super.layout()
        let width = cardSize.width - 40
        let top = cardSize.height
        upButton.frame = CGRect(x: 16, y: top - 76, width: 32, height: 28)
        place.frame = CGRect(x: 54, y: top - 72, width: width - 34, height: 20)
        scroll.frame = CGRect(x: 20, y: 96, width: width, height: top - 96 - 84)
        status.frame = CGRect(x: 20, y: 54, width: width, height: 36)
        count.frame = CGRect(x: 20, y: 20, width: 96, height: 20)
        moveLabel.frame = CGRect(x: 116, y: 20, width: 56, height: 20)
        destinations.frame = CGRect(x: 172, y: 15, width: 176, height: 26)
        moveButton.frame = CGRect(x: 354, y: 13, width: 84, height: 30)
        closeButton.frame = CGRect(x: cardSize.width - 20 - 96, y: 13, width: 96, height: 30)
    }

    private func enter(_ path: String) {
        folder = path
        rows = []
        loaded = false
        table.reloadData()
        refreshControls()
        show(nil)
        load()
    }

    private func show(rows latest: [DriveRow], keeping paths: Set<String>) {
        rows = latest
        loaded = true
        table.reloadData()
        table.selectRowIndexes(IndexSet(rows.indices.filter { paths.contains(rows[$0].path) }), byExtendingSelection: false)
        refreshControls()
        NSAccessibility.post(element: table, notification: .rowCountChanged)
    }

    private func begin(_ message: String?) {
        writes += 1
        show(message)
        refreshControls()
    }

    private func finish(_ message: String) {
        writes -= 1
        show(message)
        refreshControls()
        load()
    }

    private func control(_ title: String, _ action: Selector, symbol: String? = nil) -> DriveButton {
        let button = DriveButton(title: title, target: self, action: action)
        button.bezelStyle = .push
        if let symbol {
            button.image = NSImage(systemSymbolName: symbol, accessibilityDescription: title)
            button.imagePosition = .imageOnly
            button.toolTip = title + " (⌘↑)"
        }
        button.setAccessibilityLabel(title)
        button.identifier = .init("dialog.drive-" + title.lowercased().replacingOccurrences(of: " ", with: "-"))
        button.setAccessibilityIdentifier(button.identifier?.rawValue)
        card.addSubview(button)
        return button
    }
}

/// Buttons in the Drive browser take Tab whether or not Full Keyboard Access is on.
final class DriveButton: NSButton {
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }
}
