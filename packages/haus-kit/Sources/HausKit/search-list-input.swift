import AppKit

extension KitSearchList {
    /// Keys for a list without a search field, or while the host owns the responder.
    public func handleKey(_ event: NSEvent) -> Bool {
        guard event.modifierFlags.intersection([.command, .control, .option]).isEmpty else { return false }
        if event.keyCode == 49, match(" ", timestamp: event.timestamp) {
            surface.showsFocus = true
            surface.hovered = nil
            return true
        }
        if [115, 119, 125, 126].contains(event.keyCode) { typed = "" }
        switch event.keyCode {
        case 125: step(1); return true
        case 126: step(-1); return true
        case 36, 49, 76: commitFocus(); return true
        default: break
        }
        surface.showsFocus = true
        surface.hovered = nil
        switch event.keyCode {
        case 53: onDismiss?(.cancel)
        case 48: onDismiss?(.tab(backwards: event.modifierFlags.contains(.shift)))
        case 115: focus(items.indices.first { items[$0].available })
        case 119: focus(items.indices.last { items[$0].available })
        default:
            if let key = event.characters, key.count == 1,
                key.unicodeScalars.allSatisfy({ CharacterSet.alphanumerics.contains($0) })
            {
                match(key, timestamp: event.timestamp)
            }
        }
        return true
    }

    @objc func mouseMoved(with event: NSEvent) { pointer(event) }
    @objc func mouseExited(with event: NSEvent) { pointer(event) }

    /// Hover, press, drag, release and wheel use the rows the surface drew. A press outside dismisses.
    public func pointer(_ event: NSEvent) {
        let point = surface.convert(event.locationInWindow, from: nil)
        switch event.type {
        case .mouseMoved:
            surface.showsFocus = false
            surface.hovered = surface.index(at: point)
        case .mouseExited: surface.hovered = nil
        case .leftMouseDragged: surface.hovered = surface.index(at: point)
        case .leftMouseDown:
            surface.pressed = surface.index(at: point)
            surface.hovered = surface.pressed
            if !surface.panel.contains(point) { onDismiss?(.cancel) }
        case .leftMouseUp:
            let index = surface.pressed
            surface.pressed = nil
            if let index, index == surface.index(at: point) { commit(index) }
        case .scrollWheel:
            wheel -= event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : 30)
            let count = Int(wheel / 30)
            if count != 0 {
                wheel -= CGFloat(count * 30)
                surface.scroll(rows: count)
                accessibility?.update()
            }
        default: break
        }
    }
}
