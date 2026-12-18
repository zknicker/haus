import AppKit
import Display
import HausKit
import NovaClient

extension Command {
    var homePicker: Home.Picker? { action == .pick ? Home.Picker(rawValue: value) : nil }
    var isNativeHomePicker: Bool { homePicker == .project || homePicker == .machine }
}

extension Surface: NSTextViewDelegate {
    private var homePickers: [(Home.Picker, KitPicker)] { [(.project, projectPicker), (.machine, machinePicker)] }

    var availableHomePickers: [KitPicker] {
        homePickers.map { $0.1 }.filter { $0.isEnabled && !$0.isHiddenOrHasHiddenAncestor }
    }

    func homePickerTarget(_ choice: Home.Picker) -> Command? {
        scene.controls.first { $0.homePicker == choice }
    }

    func installHomePickers() {
        for (choice, picker) in homePickers {
            picker.isHidden = true
            picker.isEnabled = false
            picker.onChange = { [weak self, weak picker] id in
                guard let self else { return }
                client.home.choose(choice, id: id)
                window?.makeFirstResponder(choice == .project ? prompt : picker)
            }
            picker.onFocus = { [weak self, weak picker] focused, keyboard in
                guard let self, let id = picker?.identifier?.rawValue else { return }
                if focused {
                    scene.focus = id
                    scene.keyboardNavigation = keyboard
                } else if scene.focus == id {
                    scene.focus = nil
                }
                draw()
            }
            picker.onHover = { [weak self, weak picker] hovered in
                guard let self, let id = picker?.identifier?.rawValue else { return }
                if hovered { scene.hover = id } else if scene.hover == id { scene.hover = nil }
                draw()
            }
            picker.onTab = { [weak self, weak picker] backwards in
                guard let self, let picker, let window, !picker.isHiddenOrHasHiddenAncestor,
                    !moveHomeFocus(from: picker, backwards: backwards) else { return }
                if backwards { window.selectPreviousKeyView(picker) }
                else { window.selectNextKeyView(picker) }
            }
            addSubview(picker)
        }
    }

    func alignHomePickers() {
        let covered = !commands.isHidden || actions.modal || !viewer.isHidden || activeDialog != nil
        let home = client.home
        for (choice, picker) in homePickers {
            let target = homePickerTarget(choice)
            picker.isHidden = target == nil || covered
            if let target {
                picker.identifier = .init(scene.identifier(target))
                picker.frame = target.bounds
                picker.toolTip = scene.label(target)
                picker.update(options: home.options(choice).compactMap { option in
                    option.id.map { KitPicker.Option(id: $0, title: option.name, enabled: option.enabled) }
                }, selectedID: home.selected(choice)?.id, enabled: !covered && target.type == .target)
            } else {
                picker.isEnabled = false
            }
            if !picker.isEnabled, scene.hover == picker.identifier?.rawValue { scene.hover = nil }
        }
        if modelList != nil {
            if covered || homePickerTarget(.model)?.type != .target {
                closeModelPicker(animated: false)
            } else {
                placeModelPicker()
            }
        }
    }

    func moveHomeFocus(from view: NSView, backwards: Bool) -> Bool {
        guard let window, commands.isHidden, !actions.modal, viewer.isHidden,
            !prompt.isHiddenOrHasHiddenAncestor else { return false }
        var order: [NSView] = [projectPicker, prompt, machinePicker]
        if let index = scene.controls.firstIndex(where: { $0.homePicker == .model }),
            let model = buttons.first(where: { $0.tag == index }) {
            order.append(model)
        }
        if backwards { order.reverse() }
        guard let index = order.firstIndex(where: { $0 === view }),
            let next = order.dropFirst(index + 1).first(where: {
                !$0.isHiddenOrHasHiddenAncestor && ($0 as? NSControl)?.isEnabled != false
            }) else { return false }
        return window.makeFirstResponder(next)
    }

    func installPrompt() {
        promptScroll.drawsBackground = false
        promptScroll.borderType = .noBorder
        promptScroll.autohidesScrollers = true
        prompt.configure()
        prompt.multiline = true
        prompt.submit = { [weak self] in self?.client.startTask() }
        prompt.advance = { [weak self] backwards in
            guard let self, let window, !moveHomeFocus(from: prompt, backwards: backwards) else { return }
            if backwards { window.selectPreviousKeyView(prompt) }
            else { window.selectNextKeyView(prompt) }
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
            viewer.isHidden, !actions.modal, activeDialog == nil
        else { return nil }
        let menu = NSMenu(title: "New")
        menu.addItem(withTitle: "New task", action: #selector(openTaskPrompt), keyEquivalent: "").target = self
        menu.addItem(withTitle: "New project", action: #selector(openProjectPrompt), keyEquivalent: "").target = self
        if client.canCreateCaptain {
            let captain = menu.addItem(withTitle: "New Captain", action: #selector(openNewCaptain), keyEquivalent: "")
            captain.target = self
            captain.representedObject = button
        }
        return menu
    }

    @objc func openTaskPrompt() { navigate(.go(.home)) }

    func pickerMenu(_ button: TargetButton) -> NSMenu? {
        let target = scene.controls[button.tag]
        guard let picker = target.homePicker, !target.isNativeHomePicker, picker != .model else { return nil }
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
