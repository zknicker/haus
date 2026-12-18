import AppKit

extension Proof {
    func checkFeedback() throws {
        try open("Alerts & toasts", "Toast")
        let trigger = try find("Save changes")
        guard scene.feedbackToast == nil,
            !scene.controls.contains(where: { $0.title == "Complete save" || $0.title == "Fail save" })
        else { throw GalleryError.failed("The saving example starts idle") }

        view.focus(trigger)
        try key("@enter")
        let pending = try checkSaveToast(.saving, title: "Saving…")
        let spinner = scene.items.contains { $0.type == .shader && $0.option == 5 && pending.bounds.contains($0.bounds) }
        guard spinner == scene.motionEnabled, scene.focused?.id == trigger.id else {
            throw GalleryError.failed("Saving retains focus and honors motion preferences")
        }
        try save("Saving toast")

        try press("Complete save")
        _ = try checkSaveToast(.saved, title: "Saved", detail: "Takes effect on each Captain's next session.")
        try save("Saved toast")
        let close = try find("Dismiss toast")
        let theme = try find("Change theme")
        view.focus(theme)
        try hover(close)
        try click(close)
        guard scene.feedbackToast == nil, scene.focused?.id == theme.id else {
            throw GalleryError.failed("Pointer dismissal preserves an unrelated control’s focus")
        }

        try click(trigger)
        try press("Dismiss toast")
        guard scene.feedbackToast == nil, scene.state.notice == SaveNotice.dismissedPending.rawValue else {
            throw GalleryError.failed("Dismissing Saving does not cancel the write")
        }
        try press("Fail save")
        _ = try checkSaveToast(.failed, title: "Save failed", detail: "Try saving again.")
        try save("Save failed toast")

        try click(trigger)
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 4.1))
        _ = try checkSaveToast(.saving, title: "Saving…")

        try press("Fail save")
        let keyboardClose = try find("Dismiss toast")
        view.focus(keyboardClose)
        try key("@enter")
        guard scene.feedbackToast == nil, scene.focused?.id == trigger.id else {
            throw GalleryError.failed("Keyboard dismissal restores the save trigger")
        }

        try click(trigger)
        try press("Fail save")
        let dismiss = try find("Dismiss toast")
        // Bring the actual deadline forward so both holds cross it without a long wait.
        scene.transientNotice?.fireDate = Date(timeIntervalSinceNow: 0.2)
        try hover(dismiss)
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.25))
        guard scene.feedbackToast != nil else { throw GalleryError.failed("Hover did not hold the toast") }
        view.focus(dismiss)
        try hover(theme)
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.25))
        guard scene.feedbackToast != nil else { throw GalleryError.failed("Focus did not hold the toast") }
        view.focus(theme)
        RunLoop.current.run(until: Date(timeIntervalSinceNow: 0.4))
        guard scene.feedbackToast == nil, scene.focused?.id == theme.id else {
            throw GalleryError.failed("Expiry did not resume or stole focus")
        }
    }

    private func checkSaveToast(_ notice: SaveNotice, title: String, detail: String = "") throws -> Command {
        guard scene.state.notice == notice.rawValue, let toast = scene.feedbackToast,
            toast.bounds.width == 360, scene.size.width - toast.bounds.maxX == 15, toast.bounds.minY > 50,
            !scene.modal,
            let children = view.accessibilityChildren(),
            children.contains(where: { ($0 as? NSAccessibilityElement)?.accessibilityValue() as? String == title })
        else { throw GalleryError.failed("Top-end save toast and accessible title for \(title)") }
        let titles: Set<String> = ["Saving…", "Saved", "Save failed"]
        let labels = scene.items.filter { $0.type == .text && toast.bounds.contains($0.bounds) }.map(\.title)
        guard labels.filter(titles.contains) == [title], labels.first == title,
            labels.dropFirst().joined(separator: " ") == detail
        else {
            throw GalleryError.failed("The result should replace the prior toast")
        }
        try validateControls()
        return toast
    }
}
