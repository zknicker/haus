import AppKit

extension Command {
    /// A switch, an icon toggle or a `ui.checkbox`. `ui.choice`, chips, file rows and tags stay canvas targets.
    var isNativeToggle: Bool {
        (type == .target || type == .disabled) && (semanticRole == .toggle || semanticRole == .checkbox)
    }
}

extension GalleryView {
    func alignNativeToggles() {
        let targets = scene.accessibleItems.filter(\.isNativeToggle)
        let live = Set(targets.map(\.id))
        let replace = toggleGeneration != scene.generation
        toggleGeneration = scene.generation
        for id in Array(nativeToggles.keys) where replace || !live.contains(id) {
            retireNativeToggle(id)
        }
        for target in targets {
            let toggle = nativeToggles[target.id] ?? installNativeToggle(for: target)
            let enabled = target.type == .target && activeMenu == nil && scene.boardAccessibilityAllows(target)
            toggle.frame = target.bounds
            toggle.update(selected: target.selected != 0, enabled: enabled)
            // A menu owns the keys while it is open. scene.focus stays on the owner.
            if !enabled, window?.firstResponder === toggle { window?.makeFirstResponder(self) }
        }
    }

    /// Moves AppKit focus onto the toggle for `item`. False when the canvas keeps it.
    func focusNativeToggle(_ item: Command?) -> Bool {
        guard let item, let toggle = nativeToggles[item.id] else { return false }
        window?.makeFirstResponder(toggle)
        refreshFocus()
        return true
    }

    func nativeCell(_ id: String) -> NSCell? { nativePickers[id]?.cell ?? nativeToggles[id]?.cell }

    private func installNativeToggle(for target: Command) -> KitToggle {
        let targetID = target.id
        let toggle = KitToggle(label: target.title)
        toggle.onActivate = { [weak self] in
            // Resolve the current command: a covered or disabled target is no longer a control.
            guard let self, activeMenu == nil, let item = scene.controls.first(where: { $0.id == targetID })
            else { return }
            activate(item)
        }
        toggle.onFocus = { [weak self] focused, keyboard in
            guard let self else { return }
            if focused {
                scene.focus = targetID
                scene.keyboardNavigation = keyboard
            } else if scene.focus == targetID && activeMenu == nil {
                scene.focus = nil
            }
            refreshFocus()
        }
        toggle.onHover = { [weak self] hovered in
            guard let self else { return }
            if hovered { scene.hover = targetID } else if scene.hover == targetID { scene.hover = nil }
            if window?.isVisible == true { draw() }
        }
        toggle.onPress = { [weak self] pressed in
            guard let self else { return }
            if pressed {
                hideTooltip()
                cancelPress()
                scene.pressed = targetID
            } else if scene.pressed == targetID {
                scene.pressed = nil
            }
            if window?.isVisible == true { draw() }
        }
        toggle.onTab = { [weak self] backwards in self?.moveFocus(backwards: backwards) }
        nativeToggles[targetID] = toggle
        // A menu surface stays above every native control.
        addSubview(toggle, positioned: .below, relativeTo: activeMenu?.surface)
        return toggle
    }

    private func retireNativeToggle(_ id: String) {
        guard let toggle = nativeToggles.removeValue(forKey: id) else { return }
        // An accessibility client may still hold the previous story's cell.
        toggle.onActivate = nil
        toggle.onFocus = nil
        toggle.onHover = nil
        toggle.onPress = nil
        toggle.onTab = nil
        if scene.focus == id { scene.focus = nil }
        if scene.hover == id { scene.hover = nil }
        if scene.pressed == id { scene.pressed = nil }
        if window?.firstResponder === toggle { window?.makeFirstResponder(self) }
        toggle.isEnabled = false
        toggle.removeFromSuperview()
    }
}
