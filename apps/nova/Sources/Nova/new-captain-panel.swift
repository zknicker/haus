import AppKit
import HausKit
import HausModels
import NovaClient

@MainActor final class NewCaptainPanel: SurfaceModal, NSTextFieldDelegate {
    let draft: NewCaptain
    let card = NSBox()
    let nameField = NSTextField()
    let handleLabel = NSTextField(labelWithString: "@handle")
    let aboutField = NSTextField()
    let project = NSPopUpButton(frame: .zero, pullsDown: false)
    let machine = NSPopUpButton(frame: .zero, pullsDown: false)
    let model = NSPopUpButton(frame: .zero, pullsDown: false)
    let effort = NSPopUpButton(frame: .zero, pullsDown: false)
    let notice = NSTextField(wrappingLabelWithString: "")
    let cancel = NSButton(title: "Cancel", target: nil, action: nil)
    let create = NSButton(title: "Create Captain", target: nil, action: nil)
    var onClose: (AgentSummary?) -> Void = { _ in }

    init(_ draft: NewCaptain) {
        self.draft = draft
        super.init(title: "New Captain")
        wantsLayer = true
        layer?.backgroundColor = NSColor.shadowColor.withAlphaComponent(0.3).cgColor
        build()
        draft.changed = { [weak self] in self?.update() }
        update()
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }
    override var keyLoop: [NSView] { [nameField, aboutField, project, machine, model, effort, cancel, create] }
    override func cancelOperation(_ sender: Any?) { close() }

    var popups: [NSPopUpButton] { [project, machine, model, effort] }

    func close() {
        guard !draft.creating else { return }
        onClose(nil)
    }

    @objc func submit() {
        guard draft.canCreate else { return }
        draft.create { [weak self] agent in self?.onClose(agent) }
    }

    func controlTextDidChange(_ notification: Notification) {
        if notification.object as? NSTextField === nameField { draft.edit(name: nameField.stringValue) }
        else { draft.edit(about: aboutField.stringValue) }
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        switch selector {
        case #selector(NSResponder.cancelOperation(_:)): close()
        case #selector(NSResponder.insertNewline(_:)): submit()
        default: return false
        }
        return true
    }

    @objc func picked(_ sender: NSPopUpButton) {
        guard sender.selectedItem?.isEnabled == true else { return update() }
        let value = sender.selectedItem?.representedObject
        if sender === model, let pair = value as? [String], pair.count == 2 {
            draft.choose(runtime: pair[0], model: pair[1])
        } else if let id = value as? String {
            if sender === project { draft.choose(project: id) }
            else if sender === machine { draft.choose(machine: id) }
            else if let picked = AgentReasoningEffort(rawValue: id) { draft.choose(effort: picked) }
        }
        window?.makeFirstResponder(sender)
    }

    func update() {
        let idle = !draft.creating
        nameField.isEnabled = idle
        aboutField.isEnabled = idle
        handleLabel.stringValue = "@" + (draft.name.trimmingCharacters(in: .whitespaces).isEmpty ? "handle" : draft.handle)
        fill(project, placeholder: "Choose a Project", options: draft.projects.map { ($0.name, $0.id as Any) },
            selected: draft.projectID)
        fill(machine, placeholder: "No machine available", options: draft.machines.map { ($0.name, $0.id as Any) },
            selected: draft.machineID)
        fillModels()
        fill(effort, placeholder: "Default", options: draft.efforts.map { ($0.rawValue.capitalized, $0.rawValue as Any) },
            selected: draft.effort?.rawValue)
        for popup in popups {
            popup.isEnabled = idle && draft.ready && popup.menu?.items.contains { $0.isEnabled } == true
        }
        if let failure = draft.failure, failure != notice.stringValue {
            NSAccessibility.post(element: self, notification: .announcementRequested, userInfo: [
                .announcement: failure, .priority: NSAccessibilityPriorityLevel.high.rawValue,
            ])
        }
        notice.stringValue = draft.notice ?? ""
        notice.isHidden = draft.notice == nil
        notice.textColor = draft.failure == nil ? .secondaryLabelColor : .systemRed
        create.title = draft.creating ? "Creating…" : "Create Captain"
        create.isEnabled = draft.canCreate
        cancel.isEnabled = idle
    }

    private func fill(_ popup: NSPopUpButton, placeholder: String, options: [(String, Any)], selected: String?) {
        let titles = (selected == nil ? [placeholder] : []) + options.map(\.0)
        if popup.itemTitles != titles {
            popup.removeAllItems()
            if selected == nil { popup.menu?.addItem(item(placeholder, nil, enabled: false)) }
            for (title, id) in options { popup.menu?.addItem(item(title, id)) }
        }
        let index = popup.menu?.items.firstIndex { ($0.representedObject as? String) == selected } ?? 0
        if popup.numberOfItems > 0, popup.indexOfSelectedItem != index { popup.selectItem(at: index) }
    }

    private func fillModels() {
        var items: [NSMenuItem] = []
        for choice in draft.models {
            if items.last(where: \.isSectionHeader)?.title != choice.runtime { items.append(.sectionHeader(title: choice.runtime)) }
            items.append(item(choice.model.label, [choice.runtimeID, choice.model.id]))
        }
        if items.isEmpty { items = [item("No models", nil, enabled: false)] }
        if model.menu?.items.map(\.title) != items.map(\.title) {
            model.removeAllItems()
            for entry in items { model.menu?.addItem(entry) }
        }
        let selected = draft.model.map { [$0.runtimeID, $0.model.id] }
        if let index = model.menu?.items.firstIndex(where: { ($0.representedObject as? [String]) == selected }),
            model.indexOfSelectedItem != index {
            model.selectItem(at: index)
        }
    }

    private func item(_ title: String, _ value: Any?, enabled: Bool = true) -> NSMenuItem {
        let entry = NSMenuItem(title: title, action: nil, keyEquivalent: "")
        entry.representedObject = value
        entry.isEnabled = enabled
        return entry
    }
}
