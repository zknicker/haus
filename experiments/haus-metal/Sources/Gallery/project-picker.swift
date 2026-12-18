import AppKit

extension GalleryView {
    var nativeProjectTarget: Command? {
        scene.accessibleItems.first { $0.action == .projectPicker }
    }

    private func installProjectPicker() {
        projectPicker.onChange = { [weak self] id in
            guard let self, let target = nativeProjectTarget,
                let value = Int32(id), let option = scene.menus[target.id]?.first(where: { $0.value == value })
            else { return }
            scene.send(option)
            if let prompt = scene.controls.first(where: { $0.action == .edit && $0.value == Input.prompt.rawValue }) {
                focus(prompt)
            }
        }
        projectPicker.onFocus = { [weak self] focused, keyboard in
            guard let self, let target = nativeProjectTarget else { return }
            if focused {
                scene.focus = target.id
                scene.keyboardNavigation = keyboard
            } else if scene.focus == target.id {
                scene.focus = nil
            }
            refreshFocus()
        }
        projectPicker.onHover = { [weak self] hovered in
            guard let self, let target = nativeProjectTarget else { return }
            if hovered { scene.hover = target.id } else if scene.hover == target.id { scene.hover = nil }
            if window?.isVisible == true { draw() }
        }
        projectPicker.onTab = { [weak self] backwards in self?.moveFocus(backwards: backwards) }
        addSubview(projectPicker)
    }

    func alignProjectPicker() {
        let target = nativeProjectTarget
        if projectPicker.superview != nil && (target == nil || axGeneration != scene.generation) {
            // An accessibility client may still hold the previous story's popup cell.
            projectPicker.onChange = nil
            projectPicker.isEnabled = false
            projectPicker.removeFromSuperview()
            projectPicker = KitPicker(label: "Project")
        }
        guard let target else { return }
        if projectPicker.superview == nil { installProjectPicker() }
        let choices = scene.menus[target.id] ?? []
        projectPicker.frame = target.bounds
        projectPicker.update(options: choices.map {
            KitPicker.Option(id: String($0.value), title: $0.title, enabled: $0.menuEnabled)
        }, selectedID: choices.first(where: \.menuSelected).map { String($0.value) },
           enabled: target.type == .target && activeMenu == nil)
    }
}
