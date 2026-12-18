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
            if backwards { self?.focusComposer() } else { self?.focusPage() }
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
        guard let first = window?.firstResponder as? NSView else { return }
        let right = scene.browser.current.map { first.isDescendant(of: $0) } ?? false
        if right != scene.webFocused {
            scene.webFocused = right
            refresh()
        }
    }

    func closePage(_ index: Int) {
        let wasFocused = scene.webFocused
        scene.browser.close(index)
        if scene.browser.current == nil {
            scene.webFocused = false
            scene.divider = 0
            focusComposer()
            refresh()
        } else if wasFocused {
            focusPage()
        }
    }
}
