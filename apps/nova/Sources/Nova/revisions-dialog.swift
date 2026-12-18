import AppKit
import NovaClient

/// A Drive file's revisions over the page. Pick a revision to compare it with the one
/// before, or restore it as a new revision on top of the current file.
@MainActor final class RevisionsDialog: SurfaceDialog, NSTableViewDataSource, NSTableViewDelegate {
    let path: String
    let place = NSTextField(labelWithString: "")
    let list = RevisionList()
    let changes = RevisionChanges()
    private let listScroll = NSScrollView()
    private(set) var history: FileHistory?
    private(set) var busy = false
    private(set) var compareButton: NSButton!
    private(set) var restoreButton: NSButton!
    private(set) var doneButton: NSButton!
    private var work: Task<Void, Never>?

    var selected: FileRevision? {
        history?.revisions.indices.contains(list.selectedRow) == true ? history?.revisions[list.selectedRow] : nil
    }
    private var previous: FileRevision? {
        guard let revisions = history?.revisions, revisions.indices.contains(list.selectedRow + 1) else { return nil }
        return revisions[list.selectedRow + 1]
    }

    override var keyLoop: [NSView] {
        let buttons: [NSButton?] = [compareButton, restoreButton]
        let actions: [NSView] = buttons.compactMap { $0 }.filter(\.isEnabled)
        let done: [NSView] = doneButton.map { [$0] } ?? []
        let list: [NSView] = [self.list]
        return list + actions + [changes.text] + done
    }

    init(path: String) {
        self.path = path
        super.init(title: String(path.split(separator: "/").last ?? Substring(path)))
        cardSize = CGSize(width: 480, height: 468)
        setAccessibilityLabel("History of " + heading.stringValue)
        place.stringValue = path
        place.textColor = .secondaryLabelColor
        place.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        place.lineBreakMode = .byTruncatingMiddle
        let column = NSTableColumn(identifier: .init("revision"))
        list.addTableColumn(column)
        list.headerView = nil
        list.rowHeight = 36
        list.style = .inset
        list.allowsEmptySelection = false
        list.dataSource = self
        list.delegate = self
        list.identifier = .init("revisions.list")
        list.setAccessibilityIdentifier("revisions.list")
        list.setAccessibilityLabel("Revisions")
        listScroll.documentView = list
        listScroll.hasVerticalScroller = true
        listScroll.autohidesScrollers = true
        listScroll.drawsBackground = false
        changes.setAccessibilityLabel("Changes")
        for view in [place, listScroll, changes] as [NSView] { card.addSubview(view) }
        compareButton = button("Compare with Previous", #selector(compare))
        compareButton.identifier = .init("revisions.compare")
        restoreButton = button("Restore", #selector(restore))
        restoreButton.identifier = .init("revisions.restore")
        doneButton = button("Done", #selector(close))
        compareButton.setAccessibilityIdentifier("revisions.compare")
        restoreButton.setAccessibilityIdentifier("revisions.restore")
        apply()
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    func present(in surface: Surface) {
        present(in: surface, focus: list)
        load(select: nil, message: "Loading…")
    }

    override func dismiss() {
        work?.cancel()
        super.dismiss()
    }

    /// Reads the file's revisions again and selects `revisionID`, or the current revision.
    func load(select revisionID: String?, message: String?) {
        guard let client = host?.client else { return }
        work?.cancel()
        busy = true
        show(message)
        apply()
        let path = self.path
        work = Task { [weak self] in
            do {
                let history = try await client.fileHistory(path: path)
                guard let self, !Task.isCancelled else { return }
                self.history = history
                list.reloadData()
                let row = history.revisions.firstIndex { $0.revisionID == revisionID } ?? 0
                if !history.revisions.isEmpty { list.selectRowIndexes([row], byExtendingSelection: false) }
                finish(message == "Loading…" ? nil : message)
            } catch {
                guard let self, !Task.isCancelled else { return }
                finish("Couldn’t read this file’s history. " + error.localizedDescription)
            }
        }
    }

    @objc func compare() {
        guard !busy, let client = host?.client, let newer = selected, let older = previous else { return }
        busy = true
        show("Comparing…")
        apply()
        work = Task { [weak self] in
            do {
                async let before = client.fileText(older)
                async let after = client.fileText(newer)
                let texts = try await (before, after)
                guard let self, !Task.isCancelled else { return }
                if case .text(let old) = texts.0, case .text(let new) = texts.1 {
                    changes.show(RevisionLine.compare(old, new), from: older.title, to: newer.title)
                    finish(nil)
                } else {
                    changes.show(placeholder: "These revisions have no text to compare.")
                    finish("These revisions have no text to compare.")
                }
            } catch {
                guard let self, !Task.isCancelled else { return }
                finish("Couldn’t compare these revisions. " + error.localizedDescription)
            }
        }
    }

    @objc func restore() {
        guard !busy, let client = host?.client, let revision = selected, revision != history?.current else { return }
        busy = true
        show("Restoring \(revision.title)…")
        apply()
        work = Task { [weak self] in
            do {
                let restored = try await client.restoreRevision(revision)
                guard let self, !Task.isCancelled else { return }
                window?.makeFirstResponder(list)
                changes.show(placeholder: "Select a revision and compare it with the one before.")
                load(select: restored.revisionID, message: "Restored as revision \(restored.number)")
            } catch {
                guard let self, !Task.isCancelled else { return }
                finish("Couldn’t restore \(revision.title). " + error.localizedDescription)
            }
        }
    }

    @objc private func close() { dismiss() }

    private func finish(_ message: String?) {
        busy = false
        show(message)
        apply()
        if let control = window?.firstResponder as? NSControl, !control.isEnabled { window?.makeFirstResponder(list) }
    }

    private func apply() {
        compareButton.isEnabled = !busy && previous != nil
        restoreButton.isEnabled = !busy && selected != nil && selected != history?.current
        restoreButton.setAccessibilityLabel(selected.map { "Restore " + $0.title } ?? "Restore")
        compareButton.setAccessibilityLabel(selected.flatMap { newer in
            previous.map { "Compare \(newer.title) with \($0.title)" }
        } ?? "Compare with Previous")
        let loop = keyLoop
        for (index, view) in loop.enumerated() { view.nextKeyView = loop[(index + 1) % loop.count] }
    }

    func numberOfRows(in tableView: NSTableView) -> Int { history?.revisions.count ?? 0 }

    func tableView(_ tableView: NSTableView, viewFor tableColumn: NSTableColumn?, row: Int) -> NSView? {
        guard let history, history.revisions.indices.contains(row), let client = host?.client else { return nil }
        let revision = history.revisions[row]
        let detail = revision.detail(current: row == 0, in: client)
        let cell = NSTableCellView(frame: CGRect(x: 0, y: 0, width: 440, height: 36))
        let title = NSTextField(labelWithString: revision.title)
        title.font = .systemFont(ofSize: NSFont.systemFontSize, weight: .medium)
        let subtitle = NSTextField(labelWithString: detail)
        subtitle.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        subtitle.textColor = .secondaryLabelColor
        subtitle.lineBreakMode = .byTruncatingTail
        for (field, y) in [(title, 17.0), (subtitle, 2.0)] {
            field.frame = CGRect(x: 4, y: y, width: 432, height: 16)
            field.autoresizingMask = [.width]
            cell.addSubview(field)
        }
        cell.textField = title
        cell.setAccessibilityLabel(revision.title + ", " + detail)
        return cell
    }

    func tableViewSelectionDidChange(_ notification: Notification) { apply() }

    override func layout() {
        super.layout()
        let width = cardSize.width - 40, height = cardSize.height
        place.frame = CGRect(x: 20, y: height - 60, width: width, height: 16)
        listScroll.frame = CGRect(x: 20, y: height - 212, width: width, height: 144)
        list.tableColumns.first?.width = width - 4
        var x: CGFloat = 20
        for button in [compareButton, restoreButton] as [NSButton] {
            let w = ceil(button.fittingSize.width)
            button.frame = CGRect(x: x, y: height - 248, width: w, height: 28)
            x += w + 8
        }
        changes.frame = CGRect(x: 20, y: 52, width: width, height: height - 312)
        status.frame = CGRect(x: 20, y: 20, width: width - 100, height: 16)
        let w = max(84, ceil(doneButton.fittingSize.width))
        doneButton.frame = CGRect(x: cardSize.width - 20 - w, y: 14, width: w, height: 28)
    }
}

/// The revision list. Escape closes the dialog instead of stopping at the table.
@MainActor final class RevisionList: NSTableView {
    override func keyDown(with event: NSEvent) {
        if event.keyCode == 53, let dialog = enclosingDialog { dialog.cancelOperation(self) } else { super.keyDown(with: event) }
    }

    private var enclosingDialog: SurfaceModal? {
        var view = superview
        while let current = view, !(current is SurfaceModal) { view = current.superview }
        return view as? SurfaceModal
    }
}

extension Surface {
    /// Opens a Drive file's revisions by its full path, from the selected file in Drive.
    func openRevisions(path: String) {
        guard activeDialog == nil, client.server != nil else { return }
        RevisionsDialog(path: path).present(in: self)
    }

    var revisionsDialog: RevisionsDialog? { activeDialog as? RevisionsDialog }
}
