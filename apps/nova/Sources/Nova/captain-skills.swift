import AppKit
import NovaClient

extension Surface {
    /// Opens one Captain's skills over the current page. Owners and Admins can import a
    /// skill from the Captain's Computer; it lands in that Captain's own copy only.
    func showSkills(agentID: String) {
        actions.close()
        if !commands.isHidden { commands.close() }
        guard activeDialog == nil, client.server != nil else { return }
        let dialog = CaptainSkillsDialog(client, agentID: agentID, canEdit: client.canCreateCaptain)
        dialog.present(in: self, focus: dialog.list)
        dialog.start()
    }

    var openSkills: CaptainSkillsDialog? { activeDialog as? CaptainSkillsDialog }
}

/// Escape inside the list closes the dialog instead of ending a table edit that never starts.
final class SkillTable: NSTableView {
    var onCancel: (() -> Void)?

    override func cancelOperation(_ sender: Any?) { onCancel?() }

    override func keyDown(with event: NSEvent) {
        if event.keyCode == 53 { onCancel?() } else { super.keyDown(with: event) }
    }
}

@MainActor final class CaptainSkillsDialog: SurfaceDialog, NSTableViewDataSource, NSTableViewDelegate {
    let list = SkillTable()
    let source = NSPopUpButton(frame: .zero, pullsDown: false)
    private(set) lazy var add = button("Add Skill", #selector(importSelected))
    private(set) lazy var done = button("Done", #selector(finish), key: "\u{1b}")
    let agentID: String
    let canEdit: Bool
    private(set) var skills: CaptainSkills?
    /// The host skill this dialog asked the Computer to import and is waiting to see.
    private(set) var importing: CaptainSkills.Source?
    /// The Server's request id for `importing`; only its record can end the import as failed.
    private var importRequest: String?
    private var failure: String?
    private var notice: String?
    private var reads = 0
    private var reading: Task<Void, Never>?
    private var updates: Task<Void, Never>?
    private let listScroll = NSScrollView()
    private let client: Conversation

    init(_ client: Conversation, agentID: String, canEdit: Bool) {
        self.client = client
        self.agentID = agentID
        self.canEdit = canEdit
        super.init(title: "Skills")
        cardSize = CGSize(width: 460, height: 380)
        list.addTableColumn(NSTableColumn(identifier: .init("skill")))
        list.headerView = nil
        list.style = .plain
        list.rowHeight = 40
        list.backgroundColor = .clear
        list.allowsEmptySelection = true
        list.dataSource = self
        list.delegate = self
        list.identifier = .init("skills.list")
        list.setAccessibilityLabel("Captain skills")
        list.onCancel = { [weak self] in self?.dismiss() }
        listScroll.documentView = list
        listScroll.hasVerticalScroller = true
        listScroll.drawsBackground = false
        card.addSubview(listScroll)
        source.identifier = .init("skills.source")
        source.setAccessibilityLabel("Skill to add")
        source.cell?.setAccessibilityLabel("Skill to add")
        source.target = self
        source.action = #selector(sourceChanged)
        card.addSubview(source)
        source.isHidden = !canEdit
        add.isHidden = !canEdit
        _ = done
        render()
    }

    required init?(coder: NSCoder) { nil }

    override var keyLoop: [NSView] { canEdit ? [list, source, add, done] : [list, done] }

    var listedNames: [String] { skills?.skills.map(\.name) ?? [] }

    func start() {
        reload()
        guard let stream = client.computerUpdates(connected: { [weak self] in await self?.reload() }) else { return }
        updates = Task { [weak self] in
            do {
                for try await update in stream where update.computerId == self?.skills?.computerID {
                    self?.reload()
                }
            } catch is CancellationError {
            } catch {
                self?.notice = "Live updates paused. Reopen Skills to refresh."
                self?.render()
            }
        }
    }

    func reload() {
        reads += 1
        let read = reads
        reading?.cancel()
        reading = Task { [weak self, client, agentID] in
            do {
                let next = try await client.captainSkills(agentID: agentID)
                guard let self, read == reads, !Task.isCancelled else { return }
                failure = nil
                apply(next)
            } catch is CancellationError {
            } catch {
                guard let self, read == reads, !Task.isCancelled else { return }
                failure = "Couldn’t load skills. " + error.localizedDescription
                render()
            }
        }
    }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        if window == nil {
            reading?.cancel()
            updates?.cancel()
        }
    }

    @objc func finish() { dismiss() }

    @objc private func sourceChanged() { render() }

    @objc func importSelected() {
        guard canEdit, importing == nil, add.isEnabled, let id = source.selectedItem?.representedObject as? String,
            let chosen = skills?.addable.first(where: { $0.id == id })
        else { return }
        window?.makeFirstResponder(list)
        importing = chosen
        importRequest = nil
        notice = nil
        render()
        Task { [weak self, client, agentID] in
            do {
                let request = try await client.importSkill(agentID: agentID, sourceID: chosen.id)
                guard let self else { return }
                if importing == chosen { importRequest = request }
                reload()
            } catch {
                guard let self, importing == chosen else { return }
                importing = nil
                notice = CaptainSkills.title(chosen.name) + " wasn’t added. " + error.localizedDescription
                render()
                window?.makeFirstResponder(source)
            }
        }
    }

    private func apply(_ next: CaptainSkills) {
        skills = next
        if let pending = importing {
            let title = CaptainSkills.title(pending.name)
            if let row = next.skills.firstIndex(where: { $0.name == pending.name }) {
                importing = nil
                importRequest = nil
                notice = "Added " + title + " to " + next.captainName + "."
                list.reloadData()
                list.selectRowIndexes([row], byExtendingSelection: false)
                list.scrollRowToVisible(row)
            } else if let request = importRequest, case .failed(let reason) = next.imports[request] {
                importing = nil
                importRequest = nil
                notice = title + " wasn’t added. " + reason
            }
        }
        render()
        if importing != nil { schedule() }
    }

    /// Covers a Computer report that lands before the update stream connects.
    private func schedule() {
        let read = reads
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(1))
            guard let self, read == reads, importing != nil, superview != nil else { return }
            reload()
        }
    }

    private func render() {
        let selected = list.selectedRow
        list.reloadData()
        if list.numberOfRows > 0 {
            list.selectRowIndexes([min(max(selected, 0), list.numberOfRows - 1)], byExtendingSelection: false)
        }
        heading.stringValue = skills.map { $0.captainName + " Skills" } ?? "Skills"
        list.setAccessibilityLabel(skills.map { $0.captainName + " skills, \($0.skills.count)" } ?? "Captain skills")
        renderSources()
        show(message)
        needsLayout = true
    }

    private func renderSources() {
        let previous = source.selectedItem?.representedObject as? String
        let addable = skills?.addable ?? []
        source.removeAllItems()
        for skill in addable {
            source.addItem(withTitle: CaptainSkills.title(skill.name))
            source.lastItem?.representedObject = skill.id
            source.lastItem?.toolTip = skill.description
        }
        if addable.isEmpty {
            source.addItem(withTitle: skills == nil ? "Loading…" : "Every skill is added")
        } else if let index = addable.firstIndex(where: { $0.id == previous }) {
            source.selectItem(at: index)
        }
        let ready = skills?.online == true && importing == nil && !addable.isEmpty
        source.isEnabled = ready
        add.isEnabled = ready && source.selectedItem?.representedObject is String
        add.title = importing == nil ? "Add Skill" : "Adding…"
    }

    private var message: String? {
        if let failure { return failure }
        guard let skills else { return "Loading skills…" }
        if let importing { return "Importing " + CaptainSkills.title(importing.name) + "…" }
        if let notice { return notice }
        if !skills.online, canEdit { return skills.machine + " is offline. Add skills when it reconnects." }
        if skills.skills.isEmpty { return "No skills yet." }
        if canEdit, skills.sources.isEmpty { return skills.machine + " reports no skills to add." }
        return nil
    }

    override func layout() {
        super.layout()
        let width = cardSize.width
        done.frame = CGRect(x: width - 108, y: 14, width: 92, height: 32)
        status.frame = CGRect(x: 20, y: 14, width: width - 140, height: 32)
        add.frame = CGRect(x: width - 140, y: 58, width: 124, height: 32)
        source.frame = CGRect(x: 20, y: 60, width: width - 172, height: 28)
        let bottom: CGFloat = canEdit ? 102 : 58
        listScroll.frame = CGRect(x: 12, y: bottom, width: width - 24, height: cardSize.height - 52 - bottom)
        list.tableColumns.first?.width = listScroll.contentSize.width
    }

    func numberOfRows(in tableView: NSTableView) -> Int { skills?.skills.count ?? 0 }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? { CommandRow() }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        guard let skill = skills?.skills[row] else { return nil }
        let cell = NSTableCellView()
        let title = NSTextField(labelWithString: CaptainSkills.title(skill.name))
        title.font = .systemFont(ofSize: NSFont.systemFontSize, weight: .medium)
        let detail = NSTextField(labelWithString: skill.description)
        detail.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
        detail.textColor = .secondaryLabelColor
        for (index, field) in [detail, title].enumerated() {
            field.lineBreakMode = .byTruncatingTail
            field.frame = CGRect(x: 8, y: 4 + CGFloat(index) * 17, width: tableView.bounds.width - 16, height: 16)
            field.autoresizingMask = [.width]
            field.setAccessibilityElement(false)
            cell.addSubview(field)
        }
        cell.textField = title
        cell.toolTip = skill.description
        cell.setAccessibilityLabel(CaptainSkills.title(skill.name) + (skill.description.isEmpty ? "" : ", " + skill.description))
        return cell
    }
}
