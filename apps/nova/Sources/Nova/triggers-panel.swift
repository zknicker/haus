import AppKit
import HausModels
import NovaClient

extension Surface {
    /// Opens one Captain's Triggers over the current page. Owners and Admins manage them.
    func showTriggers(agentID: String) {
        actions.close()
        if !commands.isHidden { commands.close() }
        guard activeDialog == nil, client.server != nil else { return }
        let name = client.sidebar.agents.first { $0.id == agentID }?.displayName ?? "this Captain"
        let panel = TriggersPanel(client, agentID: agentID, agentName: name)
        panel.present(in: self, focus: panel.list)
        panel.reload()
    }

    var openTriggers: TriggersPanel? { activeDialog as? TriggersPanel }
}

/// Lists a Captain's Triggers, creates a webhook Trigger, sends a test fire, shows the
/// fire history and arms or disables the selected Trigger. The Server owns every record.
@MainActor final class TriggersPanel: SurfaceDialog, NSTextFieldDelegate {
    let list = NSTableView()
    let fireList = NSTableView()
    let nameField = NSTextField()
    let instructionField = NSTextField()
    let armed = NSSwitch()
    let summary = NSTextField(wrappingLabelWithString: "")
    let empty = NSTextField(wrappingLabelWithString: "")
    let listScroll = NSScrollView()
    let fireScroll = NSScrollView()
    let formLabels = ["Name", "Instruction", "Webhook: an outside system POSTs to a private URL."]
        .map { NSTextField(labelWithString: $0) }
    let armedLabel = NSTextField(labelWithString: "Armed")
    let historyLabel = NSTextField(labelWithString: "Fire history")
    private(set) lazy var newTrigger = button("New Trigger", #selector(startCreate))
    private(set) lazy var done = button("Done", #selector(finish))
    private(set) lazy var create = button("Create", #selector(submit))
    private(set) lazy var cancel = button("Cancel", #selector(cancelCreate))
    private(set) lazy var test = button("Send test fire", #selector(sendTest))
    let client: Conversation
    let agentID: String
    let agentName: String
    private(set) var rows: [Trigger] = []
    private(set) var fires: [String: [TriggerFire]] = [:]
    private(set) var creating = false
    private(set) var busy = false
    private(set) var loaded = false
    private(set) var minted: MintedTrigger?
    private var reading: Set<String> = []
    var shownFires: [TriggerFire] = []
    private var work: Task<Void, Never>?

    init(_ client: Conversation, agentID: String, agentName: String) {
        self.client = client
        self.agentID = agentID
        self.agentName = agentName
        super.init(title: "Triggers")
        heading.stringValue = "Triggers · " + agentName
        cardSize = CGSize(width: 640, height: 420)
        configureControls()
        refresh()
    }

    required init?(coder: NSCoder) { nil }

    var selected: Trigger? { rows.indices.contains(list.selectedRow) ? rows[list.selectedRow] : nil }

    override var keyLoop: [NSView] {
        if creating { return [nameField, instructionField, cancel, create] }
        let detail: [NSView] = selected == nil ? [] : [armed, test, fireList]
        let footer: [NSView] = [newTrigger, done].filter { !$0.isHidden }
        return [list] + detail + footer
    }

    override func layout() {
        super.layout()
        arrange()
    }

    override func dismiss() {
        work?.cancel()
        super.dismiss()
    }

    @objc func finish() { dismiss() }

    func reload() {
        run { panel in try await panel.load(selecting: nil) }
    }

    private func load(selecting id: String?) async throws {
        let keep = id ?? selected?.id
        let triggers = try await client.triggers(agentID: agentID)
        rows = triggers
        loaded = true
        list.reloadData()
        if let index = triggers.firstIndex(where: { $0.id == keep }) ?? (triggers.isEmpty ? nil : 0) {
            list.selectRowIndexes([index], byExtendingSelection: false)
        }
        selectionChanged()
    }

    @objc func startCreate() {
        guard !busy, client.canManageTriggers else { return }
        creating = true
        minted = nil
        nameField.stringValue = ""
        instructionField.stringValue = ""
        show(nil)
        refresh()
        window?.makeFirstResponder(nameField)
    }

    @objc func cancelCreate() {
        guard creating, !busy else { return }
        creating = false
        refresh()
        window?.makeFirstResponder(list)
    }

    @objc func submit() {
        let title = nameField.stringValue.trimmingCharacters(in: .whitespacesAndNewlines)
        guard creating, !busy, !title.isEmpty, title.count <= 200 else { return }
        let instruction = instructionField.stringValue
        run { panel in
            let made = try await panel.client.createWebhookTrigger(
                agentID: panel.agentID, title: title, instruction: instruction)
            panel.creating = false
            panel.rows.removeAll { $0.id == made.trigger.id }
            panel.rows.append(made.trigger)
            panel.list.reloadData()
            panel.list.selectRowIndexes([panel.rows.count - 1], byExtendingSelection: false)
            panel.minted = made
            panel.selectionChanged()
            panel.window?.makeFirstResponder(panel.list)
            panel.show("Created " + made.trigger.title + ". Copy the secret now; it is shown once.")
        }
    }

    @objc func sendTest() {
        guard let trigger = selected, trigger.status == .armed, !busy else { return }
        run { panel in
            let fireID = try await panel.client.testTrigger(trigger.id)
            do {
                let history = try await panel.client.triggerRuns(trigger.id)
                panel.fires[trigger.id] = history
                try await panel.load(selecting: trigger.id)
                panel.show(history.contains { $0.id == fireID } ? "Test fire sent." : "Test fire sent. History will catch up.")
            } catch let error as CancellationError {
                throw error
            } catch {
                panel.show("Test fire sent. Couldn’t refresh fire history. " + error.localizedDescription)
            }
        }
    }

    @objc func toggleArmed() {
        guard let trigger = selected, !busy else { return refresh() }
        let arm = armed.state == .on
        run { panel in
            let updated = try await panel.client.setTrigger(trigger.id, armed: arm)
            if let index = panel.rows.firstIndex(where: { $0.id == updated.id }) { panel.rows[index] = updated }
            if !arm { panel.minted = nil }
            panel.list.reloadData(forRowIndexes: IndexSet(integer: panel.list.selectedRow), columnIndexes: [0])
            panel.refresh()
            panel.show(updated.title + (arm ? " is armed." : " is disabled. It ignores fires until armed."))
        }
    }

    func selectionChanged() {
        if selected?.id != minted?.trigger.id { minted = nil }
        refresh()
        guard let trigger = selected, fires[trigger.id] == nil, reading.insert(trigger.id).inserted else { return }
        Task { [weak self] in
            defer { self?.reading.remove(trigger.id) }
            do {
                let history = try await self?.client.triggerRuns(trigger.id)
                guard let self, let history else { return }
                fires[trigger.id] = history
                if selected?.id == trigger.id { refresh() }
            } catch {
                guard !(error is CancellationError) else { return }
                self?.show("Couldn’t load fire history. " + error.localizedDescription)
            }
        }
    }

    override func cancelOperation(_ sender: Any?) {
        creating ? cancelCreate() : dismiss()
    }

    /// One Server write or read at a time. A failure keeps the form, and the switch returns
    /// to the Server's status once `busy` clears.
    private func run(_ body: @escaping @MainActor (TriggersPanel) async throws -> Void) {
        let restoreSwitch = window?.firstResponder === armed
        busy = true
        refresh()
        let pendingFocus = window?.firstResponder
        work = Task { [weak self] in
            guard let self else { return }
            do {
                try await body(self)
            } catch is CancellationError {
                return
            } catch {
                show(error.localizedDescription)
            }
            busy = false
            refresh()
            if restoreSwitch, window?.firstResponder === pendingFocus {
                window?.makeFirstResponder(armed)
            }
        }
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        switch selector {
        case #selector(NSResponder.cancelOperation(_:)): cancelOperation(control)
        case #selector(NSResponder.insertNewline(_:)): submit()
        default: return false
        }
        return true
    }

    func controlTextDidChange(_ notification: Notification) { refresh() }
}
