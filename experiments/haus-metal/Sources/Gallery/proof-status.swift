import AppKit

extension Proof {
    func checkStatus() throws {
        try checkUploadAlert()
        try checkPassiveMeter()
        try checkProgressStatus()
        try checkTranscriptLoading()
        try checkSearchShortcut()
    }

    private func checkUploadAlert() throws {
        try open("Alerts & toasts", "Error")
        let title = "1 file not uploaded · 2 uploaded"
        try requireStatusText(title)
        try requireStatusText("Brief.pdf · The connection was lost.")
        guard !scene.modal, !scene.controls.contains(where: { $0.title == title }) else {
            throw GalleryError.failed("The upload Alert should keep its text passive")
        }
        view.focus(try find("Dismiss"))
        try key("@enter")
        try requireStatusText("Dismissed")
        guard !scene.items.contains(where: { $0.type == .text && $0.title == title }) else {
            throw GalleryError.failed("Dismissing the upload Alert removes its title")
        }
        try press("Show again")
        try requireStatusText(title)
        try save("Upload failure alert")
    }

    private func checkPassiveMeter() throws {
        try open("Sliders & steppers", "Meter")
        let label = "Blippy’s week against the busiest Captain’s"
        let meter = try statusElement(label)
        guard meter.accessibilityRole() == .levelIndicator,
            meter.accessibilityValue() as? Int == Int(scene.state.amount),
            !meter.accessibilityPerformIncrement(),
            !scene.controls.contains(where: { $0.title == label })
        else { throw GalleryError.failed("Captain activity is a measured value with no input target") }
        let amount = scene.state.amount
        view.focus(try find("Amount"))
        try key("@right")
        guard scene.state.amount > amount, meter.accessibilityValue() as? Int == Int(scene.state.amount) else {
            throw GalleryError.failed("Changing the inspector updates the passive Meter’s accessible value")
        }
        try save("Captain activity meter")
    }

    private func checkProgressStatus() throws {
        try open("Progress", "Running")
        let label = "Downloading Haus App"
        let bar = try statusElement(label)
        guard bar.accessibilityRole() == .progressIndicator,
            bar.accessibilityValue() as? Int == Int(scene.state.amount)
        else { throw GalleryError.failed("Downloading exposes its current percentage") }
        try press("Waiting")
        let unknown = try statusElement(label)
        guard unknown.accessibilityRole() == .progressIndicator, unknown.accessibilityValue() == nil
        else { throw GalleryError.failed("Waiting does not report a made-up percentage") }
        let reduced = scene.reduceMotion
        view.applyMotionPreference(true)
        defer { view.applyMotionPreference(reduced) }
        guard !scene.animated, try statusElement(label).accessibilityValue() == nil else {
            throw GalleryError.failed("Reduced motion preserves the indeterminate status")
        }
        try save("Waiting download progress")
        try press("Complete")
        guard try statusElement(label).accessibilityValue() as? Int == 100 else {
            throw GalleryError.failed("Completion reports 100 percent")
        }
    }

    private func checkTranscriptLoading() throws {
        try open("Empty & loading", "Loading")
        let label = "Loading chat transcript"
        let status = try statusElement(label)
        guard status.accessibilityRole() == .staticText, !status.accessibilityPerformPress(),
            scene.animated == scene.motionEnabled
        else { throw GalleryError.failed("Only the loader exposes a named, passive loading status") }
        try save("Transcript loading")
        view.focus(try find("Finish loading"))
        try key("@enter")
        try requireStatusText("Review the latest build")
        guard !scene.animated, !view.elements.values.contains(where: { $0.accessibilityLabel() == label }) else {
            throw GalleryError.failed("Ready content replaces loading status and animation")
        }
    }

    private func checkSearchShortcut() throws {
        try open("Search & commands", "Command")
        try press("Search or run a command…")
        try insert("unmatchable", editor: view.field.editor)
        try requireStatusText("No results")
        guard !scene.controls.contains(where: { $0.action == .select }) else {
            throw GalleryError.failed("Empty results leave no command target")
        }
        try key("@escape")
        try requireStatusText("Return")
        guard scene.draft.isEmpty, !scene.controls.contains(where: { $0.title == "Return" }) else {
            throw GalleryError.failed("Escape clears the search and Return remains a passive hint")
        }
        let editor = view.field.editor
        try insert("o", editor: editor)
        guard highlightedCommand == "Home", scene.state.order == 0 else {
            throw GalleryError.failed("Typing highlights the first visible command")
        }
        try key("@down")
        guard highlightedCommand == "Inbox", linkedCommands == ["Inbox"], view.window?.firstResponder === editor else {
            throw GalleryError.failed("Down moves the highlight, exposes it and keeps the editor focused")
        }
        try insert("r", editor: editor)
        guard highlightedCommand == "Work", scene.state.order == 0, linkedCommands == ["Work"] else {
            throw GalleryError.failed("Typing highlights and links the first latest result, not the stale one")
        }
        try key("@enter")
        guard scene.state.selection == 3, view.window?.firstResponder === editor else {
            throw GalleryError.failed("Return runs the latest filtered result and keeps the editor focused")
        }
        try key("@escape")
        try insert("o", editor: editor)
        try key("@down")
        try press("control:Work")
        guard highlightedCommand == "Work", scene.state.order == 0, scene.state.selection == 3 else {
            throw GalleryError.failed("Clicking a result replaces the keyboard highlight")
        }
        try key("@enter")
        guard scene.state.selection == 3 else { throw GalleryError.failed("Return runs the clicked result") }
        try key("@escape")
        try insert("zzz", editor: editor)
        try key("@down")
        try key("@enter")
        guard scene.state.selection == 0, scene.draft == "zzz", highlightedCommand == nil else {
            throw GalleryError.failed("No matches consume arrows and Return")
        }
        try open("Search & commands", "Search")
        guard editor.accessibilityRole() != .comboBox, linkedCommands.isEmpty else {
            throw GalleryError.failed("Leaving Command resets editor accessibility")
        }
    }

    private var linkedCommands: [String?] {
        (view.field.editor.accessibilityLinkedUIElements() as? [NSAccessibilityElement] ?? [])
            .map { $0.accessibilityLabel() }
    }

    private var highlightedCommand: String? {
        scene.controls.first { $0.action == .select && $0.selected != 0 }?.title
    }

    private func statusElement(_ label: String) throws -> AccessibleControl {
        guard let element = view.elements.values.first(where: { $0.accessibilityLabel() == label }) else {
            throw GalleryError.failed("Missing accessible status \(label)")
        }
        return element
    }

    private func requireStatusText(_ title: String) throws {
        guard scene.items.contains(where: { $0.type == .text && $0.title == title }) else {
            throw GalleryError.failed("Missing visible status \(title)")
        }
    }
}
