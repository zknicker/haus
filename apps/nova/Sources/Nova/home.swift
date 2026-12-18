import AppKit
import Display
import HausKit
import NovaClient

extension Command {
    var isHomeProjectPicker: Bool { action == .pick && value == Home.Picker.project.rawValue }
}

extension Surface: NSTextViewDelegate {
    var projectTarget: Command? { scene.controls.first(where: \.isHomeProjectPicker) }

    func installProjectPicker() {
        projectPicker.isHidden = true
        projectPicker.onChange = { [weak self] id in
            guard let self else { return }
            client.home.choose(.project, id: id)
            window?.makeFirstResponder(prompt)
        }
        projectPicker.onFocus = { [weak self] focused, keyboard in
            guard let self, let target = projectTarget else { return }
            let id = scene.identifier(target)
            if focused {
                scene.focus = id
                scene.keyboardNavigation = keyboard
            } else if scene.focus == id {
                scene.focus = nil
            }
            draw()
        }
        projectPicker.onHover = { [weak self] hovered in
            guard let self, let target = projectTarget else { return }
            let id = scene.identifier(target)
            if hovered { scene.hover = id } else if scene.hover == id { scene.hover = nil }
            draw()
        }
        projectPicker.onTab = { [weak self] backwards in
            guard let self, let window, !promptScroll.isHidden else { return }
            if backwards { window.selectPreviousKeyView(projectPicker) }
            else { window.makeFirstResponder(prompt) }
        }
        addSubview(projectPicker)
    }

    func alignProjectPicker() {
        let target = projectTarget
        projectPicker.isHidden = target == nil || !commands.isHidden || actions.modal || !viewer.isHidden
        guard let target, !projectPicker.isHidden else { return }
        let home = client.home
        projectPicker.frame = target.bounds
        projectPicker.update(options: home.options(.project).compactMap { option in
            option.id.map { KitPicker.Option(id: $0, title: option.name, enabled: option.enabled) }
        }, selectedID: home.selected(.project)?.id, enabled: target.type == .target)
    }

    func installPrompt() {
        promptScroll.drawsBackground = false
        promptScroll.borderType = .noBorder
        promptScroll.autohidesScrollers = true
        prompt.configure()
        prompt.multiline = true
        prompt.submit = { [weak self] in self?.client.startTask() }
        prompt.advance = { [weak self] backwards in
            guard let self, let window else { return }
            if backwards {
                if projectPicker.isEnabled, !projectPicker.isHiddenOrHasHiddenAncestor {
                    window.makeFirstResponder(projectPicker)
                } else {
                    window.selectPreviousKeyView(prompt)
                }
            } else if let index = scene.controls.firstIndex(where: { $0.action == .prompt }),
                let next = buttons.first(where: { $0.tag > index && $0.isEnabled })
            {
                window.makeFirstResponder(next)
            } else {
                window.selectNextKeyView(prompt)
            }
        }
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
        guard target.action == .pick, !target.isHomeProjectPicker,
            let picker = Home.Picker(rawValue: target.value)
        else { return nil }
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
