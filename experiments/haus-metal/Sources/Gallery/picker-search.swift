import AppKit

extension GalleryMenu {
    static func rows(_ options: [Command], icons: Bool) -> [KitAnchoredMenu.Row] {
        options.map { option in
            switch option.menuDecoration {
            case .header: return .header(option.title)
            case .separator: return .separator
            case nil:
                let icon: String? = switch option.action {
                case .model: option.value == 2 ? "sun.max" : "rosette"
                case .project: "number"
                case .panel: "plus"
                default: nil
                }
                return .item(label: option.title, selected: option.menuSelected,
                             enabled: option.menuEnabled, icon: icons ? icon : nil)
            }
        }
    }

    func placeEmptyLabel(_ palette: Palette) {
        guard let empty, let filter else { return }
        let width = surface.panel.width - 40
        let message = NSMutableAttributedString(string: "No models match “" + filter.field.stringValue + "”",
            attributes: [.font: palette.fonts[7], .foregroundColor: palette[.text]])
        message.append(NSAttributedString(string: "\nTry a model or provider name.",
            attributes: [.font: palette.fonts[1], .foregroundColor: palette[.muted]]))
        let paragraph = NSMutableParagraphStyle()
        paragraph.alignment = .center
        paragraph.minimumLineHeight = 17
        paragraph.paragraphSpacing = 5
        message.addAttribute(.paragraphStyle, value: paragraph, range: NSRange(location: 0, length: message.length))
        empty.attributedStringValue = message
        let y = filter.frame.maxY + 18
        empty.frame = CGRect(x: surface.panel.midX - width / 2, y: y, width: width,
            height: min(100, max(0, (effort?.frame.minY ?? surface.panel.maxY) - y)))
    }
}

extension GalleryView {
    func beginFiltering(_ menu: GalleryMenu) {
        guard let search = menu.filter else { return }
        search.onChange = { [weak self, weak menu] query in
            guard let self, let menu, activeMenu === menu else { return }
            filterMenu(menu, matching: query)
        }
        search.onCommand = { [weak self, weak menu] command in
            guard let self, let menu, activeMenu === menu else { return false }
            scene.keyboardNavigation = true
            switch command {
            case #selector(moveDown(_:)): menu.step(1)
            case #selector(moveUp(_:)): menu.step(-1)
            case #selector(insertNewline(_:)): commitMenuFocus(menu)
            case #selector(cancelOperation(_:)):
                if menu.owner.value == Action.project.rawValue, let field = menu.filter?.field, !field.stringValue.isEmpty,
                    let editor = field.currentEditor() as? NSTextView
                {
                    editor.selectAll(nil)
                    editor.insertText("", replacementRange: editor.selectedRange())
                } else {
                    closeMenu()
                }
            case #selector(insertTab(_:)), #selector(insertBacktab(_:)):
                if let slider = menu.effort?.slider {
                    window?.makeFirstResponder(slider)
                } else {
                    closeMenu()
                    moveFocus(backwards: command == #selector(insertBacktab(_:)))
                }
            default: return false
            }
            return true
        }
        menu.effort?.onChange = { [weak self, weak menu] value in
            guard let self, let menu, activeMenu === menu else { return }
            scene.send(.effort, Int32(value))
        }
        menu.effort?.slider.leave = { [weak self] in self?.closeMenu() }
        menu.effort?.slider.search = { [weak self, weak search] in
            self?.window?.makeFirstResponder(search?.field)
        }
        menu.surface.layoutSubtreeIfNeeded()
        window?.makeFirstResponder(search.field)
    }

    private func filterMenu(_ menu: GalleryMenu, matching input: String) {
        guard let source = scene.menus[menu.owner.id] else { return }
        let query = input.trimmingCharacters(in: .whitespacesAndNewlines)
        var result: [Command] = []
        var provider: Command?
        for item in source {
            if item.menuDecoration == .header { provider = item; continue }
            if item.menuDecoration == .separator {
                if !result.isEmpty { result.append(item) }
                continue
            }
            guard query.isEmpty || item.action == .panel || item.title.localizedCaseInsensitiveContains(query)
                || provider?.title.localizedCaseInsensitiveContains(query) == true else { continue }
            if let provider, !result.contains(where: { $0.id == provider.id }) { result.append(provider) }
            result.append(item)
        }
        menu.replaceOptions(result)
        menu.empty?.removeFromSuperview()
        menu.empty = nil
        if result.isEmpty {
            let empty = NSTextField(wrappingLabelWithString: "")
            menu.empty = empty
            menu.surface.addSubview(empty)
            announce("No models match “\(query)”")
        }
        placeMenu()
        menu.accessibility = MenuAccessibility(view: self, menu: menu)
        // An empty query returns to the chosen row; typing starts from the first match.
        let chosen = query.isEmpty && menu.surface.isSelection
            ? result.firstIndex { $0.menuSelected && $0.menuEnabled } : nil
        menu.focus(chosen ?? result.firstIndex(where: \.menuEnabled))
        updateAccessibility()
    }
}
