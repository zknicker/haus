import AppKit
import HausModels
import NovaClient

/// Edits one claim's status and assignee. Saving writes both against the version on screen,
/// then returns focus to the same message's chip once the Server's copy is back.
final class ClaimDialog: SurfaceDialog {
    let messageID: String
    let statusLabel = NSTextField(labelWithString: "Status")
    let assigneeLabel = NSTextField(labelWithString: "Assignee")
    let statusMenu = ClaimPopUp()
    let assigneeMenu = ClaimPopUp()
    private(set) var cancel: NSButton!
    private(set) var save: NSButton!
    private(set) var saving = false
    private(set) var assignees: [ClaimAssignee]?
    private let claim: MessageClaim
    private var load: Task<Void, Never>?
    override var keyLoop: [NSView] { [statusMenu, assigneeMenu, cancel, save] }

    init(_ claim: MessageClaim, assigneeName: String?) {
        self.claim = claim
        messageID = claim.messageID
        super.init(title: "Claim #\(claim.number)")
        cardSize = CGSize(width: 380, height: 204)
        for (label, menu) in [(statusLabel, statusMenu), (assigneeLabel, assigneeMenu)] {
            label.textColor = .secondaryLabelColor
            card.addSubview(label)
            card.addSubview(menu)
            menu.setAccessibilityTitleUIElement(label)
            menu.setAccessibilityLabel(label.stringValue)
        }
        for (menu, key) in [(statusMenu, "dialog.claim-status"), (assigneeMenu, "dialog.claim-assignee")] {
            menu.identifier = .init(key)
            menu.setAccessibilityIdentifier(key)
        }
        for status in ClaimStatus.order { statusMenu.append(status.label, value: status.rawValue) }
        statusMenu.target = self
        statusMenu.action = #selector(syncAssignee)
        statusMenu.selectItem(at: ClaimStatus.order.firstIndex(of: claim.status) ?? 0)
        assigneeMenu.append(assigneeName ?? "Unassigned", value: claim.assigneeAgentID)
        cancel = button("Cancel", #selector(close))
        save = button("Save", #selector(submit), key: "\r")
        setAccessibilityHelp("Change the claim’s status or assignee")
    }

    required init?(coder: NSCoder) { nil }

    func open(in surface: Surface) {
        present(in: surface, focus: statusMenu)
        load = Task { [weak self, client = surface.client, messageID] in
            do {
                let list = try await client.claimAssignees(messageID: messageID)
                self?.fill(list)
            } catch is CancellationError {
            } catch {
                print("Claim assignees failed", error.localizedDescription)
                self?.show("Couldn’t load Captains. You can still change the status.")
            }
        }
    }

    /// Captains in this chat, plus Unassigned. A retired holder stays listed so nothing is dropped silently.
    func fill(_ list: [ClaimAssignee]) {
        assignees = list
        let currentTitle = assigneeMenu.itemArray.first?.title ?? "Captain"
        assigneeMenu.removeAllItems()
        assigneeMenu.append("Unassigned", value: nil)
        for agent in list {
            assigneeMenu.append(agent.displayName, value: agent.agentID).toolTip = "@" + agent.handle
        }
        if let id = claim.assigneeAgentID, !list.contains(where: { $0.agentID == id }) {
            assigneeMenu.append(currentTitle, value: id)
        }
        let selected = assigneeMenu.itemArray.firstIndex { ($0.representedObject as? String) == claim.assigneeAgentID }
        assigneeMenu.selectItem(at: selected ?? 0)
        syncAssignee()
        needsLayout = true
    }

    var chosenStatus: ClaimStatus {
        (statusMenu.selectedItem?.representedObject as? String).flatMap(ClaimStatus.init) ?? claim.status
    }
    var chosenAssignee: String? {
        assignees == nil ? claim.assigneeAgentID : nonEmpty(assigneeMenu.selectedItem?.representedObject as? String)
    }

    @objc func close() { dismiss() }

    @objc func submit() {
        guard !saving, let surface = host else { return }
        let status = chosenStatus
        let assignee = chosenAssignee
        guard status != claim.status || assignee != claim.assigneeAgentID else { return dismiss() }
        setSaving(true)
        show(nil)
        Task { [weak self, client = surface.client, messageID] in
            do {
                try await client.editClaim(messageID: messageID, status: status, assigneeID: assignee)
                self?.dismiss()
            } catch {
                self?.setSaving(false)
                self?.show(error.localizedDescription)
            }
        }
    }

    override func dismiss() {
        load?.cancel()
        let surface = host
        let window = surface?.window
        super.dismiss()
        if let surface, let window, let chip = surface.transcript.control(ClaimChip.key(messageID)), chip.isEnabled,
            !chip.isHiddenOrHasHiddenAncestor {
            window.makeFirstResponder(chip)
        }
    }

    @objc private func syncAssignee() {
        let finished: Set<ClaimStatus> = [.done, .closed]
        let locked = finished.contains(claim.status) && finished.contains(chosenStatus)
        assigneeMenu.isEnabled = !saving && assignees != nil && !locked
        if locked, let index = assigneeMenu.itemArray.firstIndex(where: {
            ($0.representedObject as? String) == claim.assigneeAgentID
        }) { assigneeMenu.selectItem(at: index) }
    }

    private func setSaving(_ on: Bool) {
        saving = on
        save.isEnabled = !on
        statusMenu.isEnabled = !on
        syncAssignee()
        save.title = on ? "Saving…" : "Save"
    }

    override func layout() {
        super.layout()
        let width = cardSize.width - 40
        statusLabel.frame = CGRect(x: 20, y: cardSize.height - 76, width: 90, height: 20)
        statusMenu.frame = CGRect(x: 110, y: cardSize.height - 80, width: width - 90, height: 26)
        assigneeLabel.frame = CGRect(x: 20, y: cardSize.height - 112, width: 90, height: 20)
        assigneeMenu.frame = CGRect(x: 110, y: cardSize.height - 116, width: width - 90, height: 26)
        status.frame = CGRect(x: 20, y: 52, width: width, height: 32)
        save.frame = CGRect(x: cardSize.width - 20 - 96, y: 14, width: 96, height: 30)
        cancel.frame = CGRect(x: save.frame.minX - 8 - 96, y: 14, width: 96, height: 30)
    }
}

private func nonEmpty(_ id: String?) -> String? { id?.isEmpty == false ? id : nil }

/// Pop-up buttons stay reachable by keyboard whether or not Full Keyboard Access is on.
final class ClaimPopUp: NSPopUpButton {
    init() {
        super.init(frame: .zero, pullsDown: false)
        bezelStyle = .push
    }

    required init?(coder: NSCoder) { nil }
    override var acceptsFirstResponder: Bool { isEnabled }
    override var canBecomeKeyView: Bool { isEnabled && !isHiddenOrHasHiddenAncestor }

    /// `addItem(withTitle:)` drops an earlier item with the same title; two Captains may share a name.
    @discardableResult
    func append(_ title: String, value: String?) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: #selector(pick), keyEquivalent: "")
        item.target = self
        item.representedObject = value
        menu?.addItem(item)
        return item
    }

    @objc private func pick(_ item: NSMenuItem) {
        select(item)
        NSAccessibility.post(element: self, notification: .valueChanged)
    }
}
