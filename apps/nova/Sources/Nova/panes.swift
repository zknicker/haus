import AppKit
import Display
import WebKit

extension Surface {
    func installBrowser() {
        addSubview(divider)
        divider.setAccessibilityRole(.splitter)
        divider.setAccessibilityLabel("Resize panes")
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
        let bar = scene.controls.first { $0.action == .divider }
        divider.isHidden = bar == nil
        if let bar { divider.frame = bar.bounds }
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
            window?.makeFirstResponder(editor)
            refresh()
        } else if wasFocused {
            focusPage()
        }
    }
}

final class Divider: NSView {
    override func resetCursorRects() { addCursorRect(bounds, cursor: .resizeLeftRight) }

    override func mouseDragged(with event: NSEvent) {
        guard let surface = superview as? Surface else { return }
        surface.scene.divider = Float(surface.convert(event.locationInWindow, from: nil).x)
        surface.refresh()
    }
}
