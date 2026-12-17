import AppKit
import Display
import HausKit
import NovaClient

extension Surface: NSTextViewDelegate {
    func installPrompt() {
        promptScroll.drawsBackground = false
        promptScroll.borderType = .noBorder
        promptScroll.autohidesScrollers = true
        prompt.configure()
        prompt.multiline = true
        prompt.submit = { [weak self] in self?.client.startTask() }
        prompt.placeholder = "Start a Task"
        prompt.font = .systemFont(ofSize: KitMetrics.bodySize)
        promptScroll.documentView = prompt
        prompt.setAccessibilityLabel("Start a Task")
        prompt.delegate = self
        addSubview(promptScroll)
    }

    func alignPrompt() {
        let field = scene.controls.first { $0.action == .prompt }
        let appearing = promptScroll.isHidden
        promptScroll.isHidden = field == nil
        let home = client.home
        if !prompt.hasMarkedText() { prompt.replaceContent(home.prompt) }
        guard let field else { return }
        promptScroll.frame = field.bounds
        prompt.minSize = field.bounds.size
        prompt.setFrameSize(
            CGSize(width: field.bounds.width, height: max(field.bounds.height, prompt.bounds.height)))
        if prompt.isEditable == home.submitting { prompt.isEditable = !home.submitting }
        if appearing && !scene.webFocused && commands.isHidden { window?.makeFirstResponder(prompt) }
    }

    func textDidChange(_ notification: Notification) {
        if notification.object as? NSTextView === editor {
            guard !editor.hasMarkedText(), editingChat == client.chatID else { return }
            client.edit(mentions.markdown(from: editor))
            if measureComposer() { refresh() }
            mentions.update(in: self)
        } else if !prompt.hasMarkedText() { client.home.edit(prompt.string) }
    }

    func showNewTaskMenu(from button: TargetButton) {
        guard let menu = newTaskMenu(button) else { return }
        menu.popUp(
            positioning: nil, at: CGPoint(x: button.frame.minX, y: button.frame.maxY + 3), in: self)
    }

    func newTaskMenu(_ button: TargetButton) -> NSMenu? {
        guard scene.controls[button.tag].action == .newMenu, commands.isHidden,
            viewer.isHidden, !actions.modal
        else { return nil }
        let menu = NSMenu(title: "New")
        menu.addItem(withTitle: "New task", action: #selector(openTaskPrompt), keyEquivalent: "").target = self
        return menu
    }

    @objc func openTaskPrompt() { navigate(.go(.home)) }

    func pickerMenu(_ button: TargetButton) -> NSMenu? {
        let target = scene.controls[button.tag]
        guard target.action == .pick, let picker = Home.Picker(rawValue: target.value) else { return nil }
        let menu = NSMenu(title: picker.title)
        menu.autoenablesItems = false
        let home = client.home
        let selected = home.selected(picker)
        for option in home.options(picker) {
            let item = menu.addItem(withTitle: option.name, action: #selector(choose), keyEquivalent: "")
            item.target = self
            item.tag = Int(target.value)
            item.representedObject = option
            item.isEnabled = option.enabled
            if option.id == selected?.id { item.state = .on }
        }
        return menu.items.isEmpty ? nil : menu
    }

    @objc private func choose(_ sender: NSMenuItem) {
        guard let picker = Home.Picker(rawValue: Int32(sender.tag)),
            let option = sender.representedObject as? Home.Option
        else { return }
        client.home.choose(picker, id: option.id)
        window?.makeFirstResponder(prompt)
    }
}
