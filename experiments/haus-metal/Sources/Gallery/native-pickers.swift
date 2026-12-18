import AppKit

extension GalleryView {
    func alignNativePickers() {
        let targets = scene.accessibleItems.filter {
            $0.action == .nativePicker && ($0.type == .target || $0.type == .disabled)
        }
        let replace = pickerGeneration != scene.generation
        pickerGeneration = scene.generation
        for id in Array(nativePickers.keys) where replace || !targets.contains(where: { $0.id == id }) {
            retireNativePicker(id)
        }
        for target in targets {
            let picker = nativePickers[target.id] ?? installNativePicker(for: target)
            let choices = scene.menus[target.id] ?? []
            picker.frame = target.bounds
            picker.update(options: choices.map {
                KitPicker.Option(id: String($0.value), title: $0.title, enabled: $0.menuEnabled)
            }, selectedID: choices.first(where: \.menuSelected).map { String($0.value) },
               enabled: target.type == .target && activeMenu == nil)
        }
    }

    private func installNativePicker(for target: Command) -> KitPicker {
        let targetID = target.id
        let picker = KitPicker(label: target.title)
        picker.onChange = { [weak self] id in
            guard let self, let value = Int32(id),
                let option = scene.menus[targetID]?.first(where: { $0.value == value && $0.menuEnabled })
            else { return }
            scene.send(option)
            if option.action == .project,
                let prompt = scene.controls.first(where: { $0.action == .edit && $0.value == Input.prompt.rawValue })
            {
                focus(prompt)
            }
        }
        picker.onFocus = { [weak self] focused, keyboard in
            guard let self else { return }
            if focused {
                scene.focus = targetID
                scene.keyboardNavigation = keyboard
            } else if scene.focus == targetID {
                scene.focus = nil
            }
            refreshFocus()
        }
        picker.onHover = { [weak self] hovered in
            guard let self else { return }
            if hovered { scene.hover = targetID } else if scene.hover == targetID { scene.hover = nil }
            if window?.isVisible == true { draw() }
        }
        picker.onTab = { [weak self] backwards in self?.moveFocus(backwards: backwards) }
        nativePickers[targetID] = picker
        addSubview(picker)
        return picker
    }

    private func retireNativePicker(_ id: String) {
        guard let picker = nativePickers.removeValue(forKey: id) else { return }
        // An accessibility client may still hold the previous story's popup cell.
        picker.onChange = nil
        picker.onFocus = nil
        picker.onHover = nil
        picker.onTab = nil
        if scene.focus == id { scene.focus = nil }
        if scene.hover == id { scene.hover = nil }
        if window?.firstResponder === picker {
            window?.makeFirstResponder(self)
        }
        picker.isEnabled = false
        picker.removeFromSuperview()
    }
}
