import AppKit
import HausModels
import NovaClient

/// Controls, layout and table rows for `TriggersPanel`.
extension TriggersPanel: NSTableViewDataSource, NSTableViewDelegate {
    func configureControls() {
        for (table, scroll, id, label) in [(list, listScroll, "triggers.list", "Triggers"),
            (fireList, fireScroll, "triggers.fires", "Fire history")] {
            table.addTableColumn(NSTableColumn(identifier: .init(id)))
            table.headerView = nil
            table.style = .plain
            table.backgroundColor = .clear
            table.dataSource = self
            table.delegate = self
            table.identifier = .init(id)
            table.setAccessibilityLabel(label)
            scroll.documentView = table
            scroll.hasVerticalScroller = true
            scroll.drawsBackground = false
            card.addSubview(scroll)
        }
        list.rowHeight = 40
        list.allowsEmptySelection = false
        fireList.rowHeight = 22
        fireScroll.borderType = .lineBorder
        for (field, id, label, prompt) in [(nameField, "triggers.name", "Name", "Deploy finished"),
            (instructionField, "triggers.instruction", "Instruction", "What should \(agentName) do each time it fires?")] {
            field.identifier = .init(id)
            field.setAccessibilityLabel(label)
            field.placeholderString = prompt
            field.delegate = self
            field.lineBreakMode = .byTruncatingTail
            card.addSubview(field)
        }
        for (index, label) in formLabels.enumerated() {
            label.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
            label.textColor = .secondaryLabelColor
            label.setAccessibilityElement(index == 2)
        }
        armed.target = self
        armed.action = #selector(toggleArmed)
        armed.identifier = .init("triggers.armed")
        armedLabel.setAccessibilityElement(false)
        historyLabel.font = .systemFont(ofSize: NSFont.smallSystemFontSize, weight: .semibold)
        historyLabel.setAccessibilityElement(false)
        summary.isSelectable = true
        summary.font = .systemFont(ofSize: NSFont.systemFontSize)
        summary.identifier = .init("triggers.summary")
        summary.setAccessibilityLabel("Trigger details")
        empty.textColor = .secondaryLabelColor
        for view in (formLabels as [NSView]) + [armed, armedLabel, historyLabel, summary, empty] { card.addSubview(view) }
        for control in [newTrigger, done, create, cancel, test] { control.setAccessibilityLabel(control.title) }
    }

    /// Applies the mode, selection and pending write to every control without moving focus.
    func refresh() {
        let trigger = selected
        let manage = client.canManageTriggers
        for view in (formLabels as [NSView]) + [nameField, instructionField, cancel, create] { view.isHidden = !creating }
        for view in [summary, armed, armedLabel, test, historyLabel, fireScroll] as [NSView] {
            view.isHidden = creating || trigger == nil
        }
        newTrigger.isHidden = !manage
        newTrigger.isEnabled = !busy && !creating
        nameField.isEnabled = !busy
        instructionField.isEnabled = !busy
        cancel.isEnabled = !busy
        let title = nameField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
        create.isEnabled = !busy && !title.isEmpty && title.count <= 200
        empty.isHidden = creating || trigger != nil
        empty.stringValue = !manage ? "Only Owners and Admins manage Triggers."
            : !loaded ? "Loading triggers…"
            : "No triggers yet. Add one for an outside event, or ask \(agentName) to wire one up."
        if let trigger {
            if !busy { armed.state = trigger.status == .armed ? .on : .off }
            armed.isEnabled = !busy
            armed.setAccessibilityLabel(trigger.title + " armed")
            test.isEnabled = !busy && trigger.status == .armed
            test.toolTip = trigger.status == .armed ? nil : "Arm this Trigger before sending a test fire."
            summary.stringValue = details(trigger)
            fireList.setAccessibilityLabel("Fire history for " + trigger.title)
        }
        let history = trigger.flatMap { fires[$0.id] } ?? []
        if shownFires != history {
            shownFires = history
            fireList.reloadData()
        }
        relink()
        needsLayout = true
    }

    func arrange() {
        let width = cardSize.width, top = cardSize.height - 52, x: CGFloat = 228, pane = width - 248
        listScroll.frame = CGRect(x: 12, y: 60, width: 200, height: top - 60)
        list.tableColumns.first?.width = listScroll.contentSize.width
        newTrigger.frame = CGRect(x: 16, y: 14, width: 124, height: 32)
        done.frame = CGRect(x: width - 108, y: 14, width: 92, height: 32)
        status.frame = CGRect(x: 148, y: 14, width: width - 264, height: 32)
        empty.frame = CGRect(x: x, y: top - 60, width: pane, height: 60)
        formLabels[0].frame = CGRect(x: x, y: top - 18, width: pane, height: 16)
        nameField.frame = CGRect(x: x, y: top - 44, width: pane, height: 24)
        formLabels[1].frame = CGRect(x: x, y: top - 72, width: pane, height: 16)
        instructionField.frame = CGRect(x: x, y: top - 98, width: pane, height: 24)
        formLabels[2].frame = CGRect(x: x, y: top - 126, width: pane, height: 16)
        create.frame = CGRect(x: x + pane - 92, y: 60, width: 92, height: 32)
        cancel.frame = CGRect(x: x + pane - 188, y: 60, width: 92, height: 32)
        summary.frame = CGRect(x: x, y: top - 84, width: pane, height: 84)
        armed.frame = CGRect(x: x, y: top - 116, width: 40, height: 22)
        armedLabel.frame = CGRect(x: x + 48, y: top - 114, width: 120, height: 18)
        test.frame = CGRect(x: x + pane - 140, y: top - 120, width: 140, height: 32)
        historyLabel.frame = CGRect(x: x, y: top - 146, width: pane, height: 16)
        fireScroll.frame = CGRect(x: x, y: 60, width: pane, height: top - 152 - 60)
        fireList.tableColumns.first?.width = fireScroll.contentSize.width
    }

    func numberOfRows(in tableView: NSTableView) -> Int { tableView === list ? rows.count : shownFires.count }

    func tableView(_ tableView: NSTableView, rowViewForRow row: Int) -> NSTableRowView? {
        tableView === list ? CommandRow() : nil
    }

    func tableView(_ tableView: NSTableView, viewFor column: NSTableColumn?, row: Int) -> NSView? {
        let cell = NSTableCellView()
        cell.setAccessibilityElement(true)
        cell.setAccessibilityRole(.cell)
        let width = tableView.bounds.width - 12
        if tableView === list {
            let trigger = rows[row]
            let note = activity(trigger)
            let title = label(trigger.title, in: cell, frame: CGRect(x: 6, y: 19, width: width, height: 17))
            let detail = label(note, in: cell, frame: CGRect(x: 6, y: 3, width: width, height: 15))
            detail.font = .systemFont(ofSize: NSFont.smallSystemFontSize)
            detail.textColor = .secondaryLabelColor
            cell.textField = title
            cell.setAccessibilityLabel(trigger.title + ", " + note)
        } else {
            let fire = shownFires[row]
            let text = fire.receivedAt.formatted(date: .abbreviated, time: .shortened) + " · " + fireDetail(fire)
            cell.textField = label(text, in: cell, frame: CGRect(x: 6, y: 3, width: width, height: 16))
            cell.textField?.font = .monospacedDigitSystemFont(ofSize: NSFont.smallSystemFontSize, weight: .regular)
            cell.setAccessibilityLabel(text)
        }
        return cell
    }

    func tableViewSelectionDidChange(_ notification: Notification) {
        if notification.object as AnyObject === list { selectionChanged() }
    }

    private func relink() {
        let loop = keyLoop.filter { !$0.isHiddenOrHasHiddenAncestor }
        for (index, view) in loop.enumerated() { view.nextKeyView = loop[(index + 1) % loop.count] }
    }

    private func label(_ text: String, in cell: NSView, frame: CGRect) -> NSTextField {
        let field = NSTextField(labelWithString: text)
        field.lineBreakMode = .byTruncatingTail
        field.frame = frame
        field.autoresizingMask = [.width]
        field.setAccessibilityElement(false)
        cell.addSubview(field)
        return field
    }

    func activity(_ trigger: Trigger) -> String {
        if trigger.status == .disabled { return "Disabled" }
        guard trigger.fireCount > 0, let last = trigger.lastFiredAt else { return "Never fired" }
        let when = RelativeDateTimeFormatter().localizedString(for: last, relativeTo: .now)
        return "Last fired \(when) · " + (trigger.fireCount == 1 ? "1 fire" : "\(trigger.fireCount) fires")
    }

    private func details(_ trigger: Trigger) -> String {
        var lines = [(trigger.kind == "github" ? "GitHub" : "Webhook") + " trigger · " + activity(trigger)]
        if let instruction = trigger.instruction { lines.append(instruction) }
        if let minted, minted.trigger.id == trigger.id {
            lines += ["URL: " + minted.url, "Secret, shown once: " + minted.secret]
        }
        return lines.joined(separator: "\n")
    }

    private func fireDetail(_ fire: TriggerFire) -> String {
        let size = ByteCountFormatter.string(fromByteCount: Int64(fire.payloadBytes), countStyle: .file)
        return ([size] + [fire.contentType, fire.dedupeKey.map { "key " + $0 }].compactMap { $0 }).joined(separator: " · ")
    }
}
