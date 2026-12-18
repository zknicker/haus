import AppKit

extension Proof {
    func checkOverlays() throws {
        try open("Dialogs & sheets", "Alert dialog")
        let trigger = try find("Delete Project")
        view.focus(trigger)
        try key("@enter")
        guard scene.modal, scene.focused?.title == "Cancel", view.elements[trigger.id] == nil else {
            throw GalleryError.failed("Destructive dialog should start on the safe action and isolate its controls")
        }
        try key("@back")
        guard scene.focused?.title == "Delete" else { throw GalleryError.failed("Reverse tab escaped dialog") }
        try key("@tab")
        try key("@enter")
        guard !scene.modal, scene.state.notice == 0, scene.focused?.id == trigger.id else {
            throw GalleryError.failed("Cancelled delete changed the Project or lost focus")
        }
        try click(trigger)
        let confirm = try find("Delete")
        guard view.elements[confirm.id]?.accessibilityPerformPress() == true else {
            throw GalleryError.failed("Missing delete action")
        }
        guard !scene.modal, scene.state.notice != 0, scene.focused?.title == "Start over"
        else { throw GalleryError.failed("Delete confirmation focus") }
        try validateControls()
        try key("@enter")
        guard scene.focused?.id == trigger.id else { throw GalleryError.failed("Restart alert example") }

        try open("Dialogs & sheets", "Sheet")
        try press("Preferences")
        guard scene.focused?.title == "Close sheet", scene.controls.count == 4 else {
            throw GalleryError.failed("Sheet control scope")
        }
        let notifications = try find("Notifications")
        try key("@tab")
        guard view.window?.firstResponder === (try nativeToggle(notifications)) else {
            throw GalleryError.failed("Sheet Tab did not reach the native switch")
        }
        try key("@space")
        guard try find("Notifications").selected == 0,
            try axElement(notifications)?.accessibilityValue() as? Int == 0
        else { throw GalleryError.failed("Sheet toggle state") }
        try press("Sounds")
        try key("@escape")
        guard !scene.modal, scene.focused?.title == "Preferences" else { throw GalleryError.failed("Sheet focus") }
        try press("Preferences")
        guard try find("Sounds").selected != 0 else { throw GalleryError.failed("Lost live preference") }
        try press("Done")
        guard scene.state.notice != 0, !scene.modal else { throw GalleryError.failed("Done kept the sheet open") }

        try open("Dialogs & sheets", "Popover")
        let anchor = try find("Details")
        try click(anchor)
        guard let panel = scene.accessibleItems.first(where: { $0.type == .card }),
            panel.bounds.maxX == anchor.bounds.maxX, panel.bounds.minY > anchor.bounds.maxY,
            scene.focused?.title == "Close"
        else { throw GalleryError.failed("Popover lost its trigger") }
        try save("Project details popover")
        try pointerClick(at: CGPoint(x: anchor.bounds.midX, y: anchor.bounds.midY))
        guard !scene.modal, scene.focused?.id == anchor.id else { throw GalleryError.failed("Outside dismissal") }
        try checkDetailsDismissal(anchor)
        try checkReferencePreviews()
    }

    private func checkDetailsDismissal(_ anchor: Command) throws {
        try click(anchor)
        guard let panel = scene.accessibleItems.first(where: { $0.type == .card }), scene.modal,
            view.elements[anchor.id] == nil
        else { throw GalleryError.failed("Details popover did not isolate its trigger") }
        try key("@tab")
        guard scene.focused?.title == "Close" else { throw GalleryError.failed("Details Tab escaped popover") }
        try pointerClick(at: CGPoint(x: panel.bounds.minX + 4, y: panel.bounds.maxY - 4))
        guard scene.modal, scene.focused?.title == "Close" else {
            throw GalleryError.failed("Click inside Details dismissed it or lost focus")
        }
        try key("@escape")
        guard !scene.modal, scene.focused?.id == anchor.id else { throw GalleryError.failed("Details Escape focus") }
        try click(anchor)
        try pointerClick(at: CGPoint(x: anchor.bounds.midX, y: anchor.bounds.minY - 40))
        guard !scene.modal, scene.focused?.id == anchor.id else {
            throw GalleryError.failed("Details outside click focus")
        }
        try click(anchor)
        try press("Close")
        guard !scene.modal, scene.focused?.id == anchor.id else { throw GalleryError.failed("Details Close focus") }
    }

    private func checkReferencePreviews() throws {
        try open("Hover cards")
        let tiny = try find("Tiny")
        try hover(tiny)
        guard let timer = view.referenceDelay, scene.state.preview == 0 else {
            throw GalleryError.failed("Reference preview opened before hover intent")
        }
        try hover(find("Blippy"))
        guard !timer.isValid else { throw GalleryError.failed("Stale hover timer") }
        view.referenceDelay?.fire()
        guard scene.state.preview == 1 else { throw GalleryError.failed("Delayed pointer preview") }
        try key("@escape")
        guard scene.state.preview == 0 else { throw GalleryError.failed("Dismiss hover preview") }
        view.focus(tiny)
        guard scene.state.preview == 2 else { throw GalleryError.failed("Immediate keyboard preview") }
        try key("@space")
        try hover(find("Blippy"))
        guard scene.state.selection == 2 else { throw GalleryError.failed("Pinned preview moved") }
        try press("Dismiss preview")
        guard scene.state.selection == 0, scene.state.preview == 0, scene.focused?.id == tiny.id
        else { throw GalleryError.failed("Dismiss preview focus") }
        try choose(tiny, "Keep open")
        try key("@escape")
        guard scene.state.selection == 0, scene.focused?.id == tiny.id else {
            throw GalleryError.failed("Escape pinned preview")
        }
    }
}
