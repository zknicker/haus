import AppKit
import Display
import HausKit
import WebKit

extension Surface {
    func installBrowser() {
        addSubview(divider)
        divider.isUncovered = { [weak self] in
            guard let self else { return false }
            return commands.isHidden && viewer.isHidden && !actions.modal
        }
        divider.onTab = { [weak self] backwards in
            guard let self else { return }
            // Tab follows the visual order: the divider sits between the panes.
            focusPane(trailing: !backwards)
        }
        divider.onResize = { [weak self] position, viaKeyboard in
            guard let self else { return }
            if viaKeyboard { scene.keyboardNavigation = true }
            scene.divider = Float(position)
            refresh()
        }
        divider.onFocusChange = { [weak self] focus in
            guard let self else { return }
            let previousRing = scene.focusRing
            let id = divider.identifier?.rawValue
            if focus == .unfocused {
                if scene.focus == id { scene.focus = nil }
            } else {
                scene.keyboardNavigation = focus == .keyboard
                scene.focus = id
            }
            if previousRing != scene.focusRing { draw() }
        }
        transcript.openLink = { [weak self] url in
            guard let self else { return }
            scene.browser.open(url)
            focusPage()
        }
        scene.browser.changed = { [weak self] in self?.refresh() }
    }

    func alignBrowser() {
        let browser = scene.browser
        let pageFrame = scene.controls.first { $0.action == .webContent }?.bounds
        for page in browser.pages {
            if page.superview == nil { addSubview(page, positioned: .below, relativeTo: divider) }
            page.isHidden = page !== browser.current || pageFrame == nil
            if let pageFrame, !page.isHidden { page.frame = pageFrame }
        }
        if let split = KitPaneSplitter.layout(in: scene.items) {
            divider.identifier = NSUserInterfaceItemIdentifier(scene.identifier(split.target))
            divider.update(target: split.target, range: split.range)
        } else {
            divider.conceal()
        }
        guard let window, window.contentMinSize.width != scene.minimumWidth else { return }
        window.contentMinSize.width = scene.minimumWidth
        if bounds.width < scene.minimumWidth {
            window.setContentSize(CGSize(width: scene.minimumWidth, height: bounds.height))
        }
    }

    func installPaneCommands(_ menu: NSMenu) {
        let commands: [(String, Selector, String, NSEvent.ModifierFlags)] = [
            ("Swap Chat and Web Panes", #selector(swapPanes), "x", [.command, .option]),
            ("Focus Left Pane", #selector(focusLeadingPane), String(UnicodeScalar(NSLeftArrowFunctionKey)!), [.command, .control]),
            ("Focus Right Pane", #selector(focusTrailingPane), String(UnicodeScalar(NSRightArrowFunctionKey)!), [.command, .control]),
        ]
        for (title, action, key, modifiers) in commands {
            let item = menu.addItem(withTitle: title, action: action, keyEquivalent: key)
            item.keyEquivalentModifierMask = modifiers
            item.target = self
        }
    }

    /// Mirrors the divider so each pane keeps its width while the panes trade sides.
    @objc func swapPanes() {
        guard scene.browser.current != nil else { return }
        if scene.divider > 0, let split = KitPaneSplitter.layout(in: scene.items) {
            let position = split.target.bounds.midX - 0.5
            scene.divider = Float(split.range.minX + split.range.maxX - position)
        }
        scene.panesSwapped.toggle()
        refresh()
    }

    @objc func focusLeadingPane() { focusPane(trailing: false) }
    @objc func focusTrailingPane() { focusPane(trailing: true) }

    /// Focuses the visually leading or trailing pane; the web page is trailing unless swapped.
    func focusPane(trailing: Bool) {
        guard scene.browser.current != nil else { return }
        if trailing != scene.panesSwapped { focusPage() } else {
            focusComposer()
            trackPaneFocus()
        }
    }

    func selectPage(_ index: Int) {
        scene.browser.select(index)
        focusPage()
    }

    func focusPage() {
        guard let page = scene.browser.current else { return }
        window?.makeFirstResponder(page)
        trackPaneFocus()
    }

    func trackPaneFocus() {
        guard let first = window?.firstResponder as? NSView, !isHistoryControl(first) else { return }
        let right = scene.browser.current.map { first.isDescendant(of: $0) } ?? false
        if right != scene.webFocused {
            scene.webFocused = right
            refresh()
        }
    }

    /// Back and Forward belong to the window, so focusing them keeps the focused pane they step.
    private func isHistoryControl(_ view: NSView) -> Bool {
        guard let button = view as? TargetButton, button.superview === self,
            scene.controls.indices.contains(button.tag)
        else { return false }
        return [.back, .forward].contains(scene.controls[button.tag].action)
    }

    func closePage(_ index: Int) {
        let wasFocused = scene.webFocused
        scene.browser.close(index)
        if scene.browser.current == nil {
            scene.webFocused = false
            scene.divider = 0
            scene.panesSwapped = false
            focusComposer()
            refresh()
        } else if wasFocused {
            focusPage()
        }
    }
}
