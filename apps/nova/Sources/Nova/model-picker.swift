import AppKit
import HausKit
import HausModels
import NovaClient

/// The Home Model choice uses the same searchable Kit list as the gallery.
extension Surface {
    func showModelPicker(from button: TargetButton) {
        guard modelList == nil, scene.controls.indices.contains(button.tag),
            scene.controls[button.tag].homePicker == .model, commands.isHidden, viewer.isHidden, !actions.modal
        else { return }
        let home = client.home
        let selected = home.selected(.model)?.id
        var items: [KitSearchList.Item] = []
        let options = home.options(.model)
        for provider in [.chatgpt, .claude, .xai, .gemini, .openrouter] as [ModelProvider] {
            let models = options.filter { $0.id.map(ModelProvider.forModel) == provider }
            guard !models.isEmpty else { continue }
            let name = switch provider {
            case .chatgpt: "ChatGPT"
            case .openrouter: "OpenRouter"
            case .xai: "xAI"
            default: provider.rawValue.capitalized
            }
            items.append(.init(id: "group/" + provider.rawValue, title: name, kind: .heading))
            for model in models {
                guard let id = model.id else { continue }
                items.append(.init(id: id, title: model.name, selected: id == selected, enabled: model.enabled,
                    icon: provider == .claude ? "sun.max" : "rosette"))
            }
        }
        guard !items.isEmpty else { return }
        let efforts = home.options(.effort)
        let index = efforts.firstIndex { $0.id == home.selected(.effort)?.id } ?? 0
        let list = KitSearchList.models(title: Home.Picker.model.title, items: items,
            levels: efforts.map(\.name), selected: index)
        list.effort?.onChange = { [weak self] index in
            self?.client.home.choose(.effort, id: efforts[index].id)
        }
        list.onCommit = { [weak self, weak list] index in
            guard let self, let list, modelList === list else { return }
            let id = list.items[index].id
            closeModelPicker(restoring: button)
            client.home.choose(.model, id: id)
        }
        list.onDismiss = { [weak self, weak list] dismissal in
            guard let self, let list, modelList === list else { return }
            closeModelPicker(restoring: button)
            if case .tab(let backwards) = dismissal, let window, !moveHomeFocus(from: button, backwards: backwards) {
                if backwards { window.selectPreviousKeyView(button) } else { window.selectNextKeyView(button) }
            }
        }
        list.onInput = { [weak self] in self?.scene.keyboardNavigation = true }
        list.onPlace = { [weak self] in self?.placeModelPicker() }
        list.onFilter = { [weak self] in
            guard let self else { return }
            NSAccessibility.post(element: self, notification: .layoutChanged)
        }
        list.announce = { [weak self] message in
            guard let window = self?.window else { return }
            NSAccessibility.post(
                element: window, notification: .announcementRequested,
                userInfo: [.announcement: message, .priority: NSAccessibilityPriorityLevel.medium.rawValue])
        }
        modelList = list
        list.surface.showsFocus = scene.keyboardNavigation
        addSubview(list.surface, positioned: .above, relativeTo: nil)
        placeModelPicker()
        list.start(animated: motionAllowed)
    }

    func placeModelPicker() {
        guard let list = modelList, let target = homePickerTarget(.model) else { return }
        list.place(
            anchor: target.bounds, viewport: bounds, palette: Palette(scene),
            width: max(180, target.bounds.width), trailing: true, preferAbove: true, listHeight: 247.5)
    }

    /// Focus returns to the control that opened the list unless the host names another.
    func closeModelPicker(restoring responder: NSResponder? = nil, animated: Bool = true) {
        guard let list = modelList else { return }
        modelList = nil
        list.close(restoring: responder, animated: animated && motionAllowed)
        if let responder, window?.firstResponder !== responder { window?.makeFirstResponder(responder) }
    }

    override func hitTest(_ point: NSPoint) -> NSView? {
        guard let list = modelList else { return super.hitTest(point) }
        let local = convert(point, from: superview)
        return bounds.contains(local) ? list.surface.hitTest(local) ?? self : super.hitTest(point)
    }

    override func mouseDragged(with event: NSEvent) {
        if let list = modelList { list.pointer(event) } else { super.mouseDragged(with: event) }
    }

    override func mouseUp(with event: NSEvent) {
        if let list = modelList { list.pointer(event) } else { super.mouseUp(with: event) }
    }
}
