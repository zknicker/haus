import AppKit
import NovaClient

/// Names a new Project. Create stays disabled until the name has text, and a refusal
/// stays inline so the person can fix the name without reopening the prompt.
@MainActor final class ProjectPrompt: SurfaceDialog, NSTextFieldDelegate {
    let field = NSTextField(string: "")
    private(set) lazy var create = button("Create", #selector(submit), key: "\r")
    private(set) lazy var cancel = button("Cancel", #selector(close), key: "\u{1b}")
    private(set) var saving = false
    private let start: @MainActor (String) async throws -> Void

    init(start: @escaping @MainActor (String) async throws -> Void) {
        self.start = start
        super.init(title: "New project")
        field.placeholderString = "planning"
        field.setAccessibilityLabel("Project name")
        field.identifier = .init("project.name")
        field.setAccessibilityIdentifier("project.name")
        field.delegate = self
        card.addSubview(field)
        create.isEnabled = false
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    override var keyLoop: [NSView] { [field, cancel, create] }

    var name: String { field.stringValue.trimmingCharacters(in: .whitespacesAndNewlines) }

    override func layout() {
        super.layout()
        let width = cardSize.width - 40
        field.frame = CGRect(x: 20, y: cardSize.height - 76, width: width, height: 24)
        status.frame = CGRect(x: 20, y: 52, width: width, height: 32)
        create.frame = CGRect(x: cardSize.width - 108, y: 14, width: 92, height: 32)
        cancel.frame = CGRect(x: cardSize.width - 204, y: 14, width: 92, height: 32)
    }

    func controlTextDidChange(_ notification: Notification) {
        show(nil)
        update()
    }

    func control(_ control: NSControl, textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        handled(selector) { submit() }
    }

    override func dismiss() {
        if !saving { super.dismiss() }
    }

    @objc func close() { dismiss() }

    @objc func submit() {
        let name = self.name
        guard !saving, !name.isEmpty else { return }
        saving = true
        update()
        Task {
            do {
                try await start(name)
                saving = false
                dismiss()
            } catch {
                saving = false
                update()
                show(error.localizedDescription)
                window?.makeFirstResponder(field)
            }
        }
    }

    private func update() {
        create.isEnabled = !saving && !name.isEmpty
        field.isEditable = !saving
        cancel.isEnabled = !saving
    }
}

extension Surface {
    @objc func openProjectPrompt() {
        guard activeDialog == nil, client.server != nil else { return }
        let prompt = ProjectPrompt { [weak self] name in
            guard let self else { return }
            try await client.createProject(named: name)
        }
        prompt.present(in: self, focus: prompt.field)
    }
}
