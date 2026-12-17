import AppKit
import Display
import NovaClient

extension Surface: NSTextViewDelegate {
    var prompt: NSTextView { promptScroll.documentView as! NSTextView }

    func installPrompt() {
        promptScroll.drawsBackground = false
        promptScroll.borderType = .noBorder
        promptScroll.autohidesScrollers = true
        prompt.drawsBackground = false
        prompt.isRichText = false
        prompt.allowsUndo = true
        prompt.font = .systemFont(ofSize: 15)
        prompt.textContainer?.lineFragmentPadding = 0
        prompt.setAccessibilityLabel("Start a Task")
        prompt.delegate = self
        addSubview(promptScroll)
    }

    func alignPrompt() {
        let field = scene.controls.first { $0.action == .prompt }
        let appearing = promptScroll.isHidden
        promptScroll.isHidden = field == nil
        let home = client.home
        if prompt.string != home.prompt {
            prompt.string = home.prompt
            prompt.undoManager?.removeAllActions(withTarget: prompt)
        }
        guard let field else { return }
        promptScroll.frame = field.bounds
        if prompt.isEditable == home.submitting { prompt.isEditable = !home.submitting }
        if appearing && !scene.webFocused && commands.isHidden { window?.makeFirstResponder(prompt) }
    }

    func textDidChange(_ notification: Notification) {
        client.home.edit(prompt.string)
    }

    func textView(_ textView: NSTextView, doCommandBy selector: Selector) -> Bool {
        guard selector == #selector(NSResponder.insertNewline(_:)),
            NSApp.currentEvent?.modifierFlags.contains(.shift) != true, !textView.hasMarkedText()
        else { return false }
        client.startTask()
        return true
    }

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
