import AppKit

extension Surface {
    override var acceptsFirstResponder: Bool { client.sections.current != nil }

    override func mouseDown(with event: NSEvent) {
        if let list = modelList { return list.pointer(event) }
        let point = convert(event.locationInWindow, from: nil)
        guard commands.isHidden, let item = scene.hit(point) else {
            if commands.isHidden, let band = scene.controls.first(where: { $0.action == .toggleSidebar }),
                point.y < band.bounds.maxY + band.bounds.minY {
                if event.clickCount == 2 { window?.performZoom(nil) }
                else { window?.performDrag(with: event) }
                return
            }
            return super.mouseDown(with: event)
        }
        guard item.action == .editor || item.action == .prompt
        else { return super.mouseDown(with: event) }
        focusComposer()
    }

    override func keyDown(with event: NSEvent) {
        guard client.sections.current != nil else { return super.keyDown(with: event) }
        let rows = Int32(scene.items.filter { $0.type == .value && $0.title == "entry" }.count)
        switch event.keyCode {
        case 125: scene.sectionScroll += 1
        case 126: scene.sectionScroll -= 1
        case 121: scene.sectionScroll += rows
        case 116: scene.sectionScroll -= rows
        default: return super.keyDown(with: event)
        }
        refresh()
    }

    override func scrollWheel(with event: NSEvent) {
        if let list = modelList { return list.pointer(event) }
        let point = convert(event.locationInWindow, from: nil)
        let sidebar = scene.controls.first { $0.action == .sidebar }
        let overSidebar = sidebar.map { point.x >= $0.bounds.minX && point.x < $0.bounds.maxX } ?? false
        guard overSidebar || client.sections.current != nil else { return }
        let row: CGFloat = overSidebar ? 31.5 : 60
        wheel -= event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : row)
        let steps = Int32(wheel / row)
        if steps != 0 {
            wheel -= CGFloat(steps) * row
            if !overSidebar { scene.sectionScroll += steps }
            refresh(scroll: overSidebar ? steps : 0)
            syncHoverToPointer()
        }
    }
}
