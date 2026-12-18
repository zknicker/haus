import AppKit

/// Switches and checkboxes are AppKit NSButtons. These helpers reach the same view, cell and
/// responder a person or a Mac accessibility client uses, never the canvas stand-in.
extension Proof {
    func nativeToggle(_ item: Command) throws -> KitToggle {
        guard item.isNativeToggle, let toggle = view.nativeToggles[item.id] else {
            throw GalleryError.failed("Missing native toggle \(item.title) on \(scene.current.title)")
        }
        return toggle
    }

    /// The element an accessibility client sees. A native toggle exposes its cell and no synthetic element.
    func axElement(_ item: Command) throws -> (any NSAccessibilityProtocol)? {
        guard item.isNativeToggle else { return view.elements[item.id] }
        guard view.elements[item.id] == nil, let cell = try nativeToggle(item).cell else {
            throw GalleryError.failed("\(item.title) has two accessibility owners or no cell")
        }
        return cell
    }

    /// AppKit tracks a click inside `mouseDown`, so queue the release it waits for. A disabled
    /// button never tracks. Queueing for it would leave a stray release for the next control.
    func clickNative(_ item: Command, at point: CGPoint, releasingAt end: CGPoint? = nil) throws {
        let toggle = try nativeToggle(item)
        guard view.hitTest(view.convert(point, to: view.superview)) === toggle else {
            throw GalleryError.failed("Pointer missed the native toggle \(item.title)")
        }
        let down = try pointer(.leftMouseDown, at: view.convert(point, to: nil))
        if toggle.isEnabled {
            // Chronological drag then release, in order, for the tracking loop to read.
            let release = view.convert(end ?? point, to: nil)
            if end != nil { NSApp.postEvent(try pointer(.leftMouseDragged, at: release), atStart: false) }
            NSApp.postEvent(try pointer(.leftMouseUp, at: release), atStart: false)
        }
        toggle.mouseDown(with: down)
    }

    func crossing(_ toggle: KitToggle, entered: Bool) throws {
        guard let event = NSEvent.enterExitEvent(
            with: entered ? .mouseEntered : .mouseExited, location: .zero, modifierFlags: [], timestamp: 0,
            windowNumber: view.window!.windowNumber, context: nil, eventNumber: 1, trackingNumber: 0,
            userData: nil)
        else { throw GalleryError.failed("Toggle pointer crossing") }
        if entered { toggle.mouseEntered(with: event) } else { toggle.mouseExited(with: event) }
    }
}
