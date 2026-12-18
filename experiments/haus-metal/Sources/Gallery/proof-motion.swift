import AppKit

extension Proof {
    func exerciseComposerMotion() throws {
        // Drive the same projection by hand while the proof window is occluded.
        let refresh = scene.changed
        scene.changed = {
            scene.fitComposer(view.field.messageHeight(in: scene))
            scene.projectComposer(view.renderer.composer, animate: true)
            refresh()
        }
        defer { scene.changed = refresh }
        let start = try find("Send")
        try verifyMarkedComposerDraft(send: start)
        try key("@command-newline")
        guard view.renderer.composer.active, let window = view.window else {
            throw GalleryError.failed("No expansion on Command-Return")
        }
        for delta: Float in [0.045, 0.255] {
            view.advanceComposer(by: delta)
            guard let target = scene.controls.first(where: { $0.action == .edit }),
                view.field.frame == target.bounds, window.firstResponder === view.field.editor,
                view.field.editor.accessibilityRole() == .textArea,
                view.field.editor.accessibilityLabel() == target.title else {
                throw GalleryError.failed("Native editor lost its frame, focus or name in composer transition")
            }
            for action in ["Attach file", "Send"] {
                let target = try find(action)
                let rect = window.convertToScreen(view.convert(target.bounds, to: nil))
                guard view.elements[target.id]?.accessibilityFrame() == rect,
                    scene.hit(CGPoint(x: target.bounds.midX, y: target.bounds.midY))?.id == target.id else {
                    throw GalleryError.failed("Stale \(action) frame in composer transition")
                }
            }
        }
        guard try find("Send").bounds != start.bounds, !view.renderer.composer.active else {
            throw GalleryError.failed("Action did not settle in the expanded toolbar")
        }

        try press("Attach file")
        view.advanceComposer(by: 0.055)
        let partial = try find("Remove attachment")
        guard view.renderer.composer.active, !partial.bounds.isEmpty,
            view.elements[partial.id]?.accessibilityFrame() == window.convertToScreen(view.convert(partial.bounds, to: nil)),
            scene.hit(CGPoint(x: partial.bounds.midX, y: partial.bounds.midY))?.id == partial.id
        else { throw GalleryError.failed("File action did not follow the moving strip") }
        try save("Attachment transition")
        view.advanceComposer(by: 0.3)
        try press("Remove attachment")
        view.advanceComposer(by: 0.3)
        if let field = scene.controls.first(where: { $0.action == .edit }) { view.focus(field) }
    }

    private func verifyMarkedComposerDraft(send: Command) throws {
        let editor = view.field.editor
        let draft = scene.draft
        let selection = editor.selectedRange()
        editor.setMarkedText("に", selectedRange: NSRange(location: 1, length: 0), replacementRange: selection)
        let marked = editor.markedRange()
        view.refresh()
        guard let action = view.elements[send.id] else { throw GalleryError.failed("Send accessibility action") }
        _ = action.accessibilityPerformPress()
        guard editor.hasMarkedText(), editor.markedRange() == marked, scene.draft == draft, scene.submitted.isEmpty else {
            throw GalleryError.failed("Redraw or Send replaced marked composer text")
        }
        editor.insertText("", replacementRange: marked)
        editor.setSelectedRange(selection)
    }

    func crowdedTask() throws {
        try open("Task chat")
        try press("Message")
        try insert("Keep going", editor: view.field.editor)
        try enter(view.field.editor)
        try press("Attach file")
        try press("Message")
        try insert("One\nTwo\nThree", editor: view.field.editor)
        for title in [
            "Running bun test…", "Read shortcut-groups.ts", "Edited shortcut-groups.ts",
            "Ran bun test apps/website/src/features/shortcuts",
        ] { try press(title) }
        try validateControls()
        guard let last = scene.items.first(where: { $0.type == .text && $0.title == "8 passed" }),
            let sent = scene.items.first(where: { $0.type == .value && $0.title == "submitted" }),
            last.bounds.maxY <= sent.bounds.minY
        else { throw GalleryError.failed("Expanded activity obscures the sent message") }
        view.renderer.finishDisclosure()
        try save("Task tight")
    }

    func taskMotion(_ metrics: inout [String: CGFloat]) throws {
        let wasReduced = scene.reduceMotion
        let wasPaused = scene.state.paused != 0
        view.applyMotionPreference(false)
        defer {
            if wasPaused != (scene.state.paused != 0) { scene.send(.pause) }
            view.applyMotionPreference(wasReduced)
        }
        try open("Task chat", "Complete")
        if wasPaused { try press("Play") }
        guard let toggle = scene.controls.first(where: { $0.semanticRole == .disclosure }) else {
            throw GalleryError.failed("Missing activity")
        }
        let crop = CGRect(x: toggle.bounds.minX - 12, y: toggle.bounds.minY - 16, width: 617, height: 154)
        let renderer = view.renderer
        try save("task", crop: CGRect(origin: crop.origin, size: .init(width: crop.width, height: 62)))
        try hover(toggle)
        try click(toggle)
        renderer.advanceDisclosure(by: 0.055)
        guard let height = renderer.disclosureHeight, height > 0, height < 92 else {
            throw GalleryError.failed("No intermediate opening frame")
        }
        guard let body = scene.items.first(where: { $0.type == .disclosureBody }) else {
            throw GalleryError.failed("Missing activity body")
        }
        metrics["activityHeight"] = body.bounds.height
        metrics["opening55ms"] = CGFloat(height)
        try save("opening", crop: crop)
        let last = try find("Ran bun test apps/website/src/features/shortcuts")
        let point = view.convert(CGPoint(x: last.bounds.midX, y: last.bounds.midY), to: nil)
        view.mouseDown(with: try pointer(.leftMouseDown, at: point))
        view.mouseUp(with: try pointer(.leftMouseUp, at: point))
        guard try find(last.title).selected == 0 else { throw GalleryError.failed("Hidden step took a click") }
        renderer.advanceDisclosure(by: 0.165)
        guard !renderer.revealing else { throw GalleryError.failed("Unsettled activity") }
        try hover(toggle)
        try save("expanded", crop: crop)
        try click(toggle)
        renderer.advanceDisclosure(by: 0.055)
        guard let closing = renderer.disclosureHeight, closing > height, closing < 92 else {
            throw GalleryError.failed("No intermediate closing frame")
        }
        metrics["closing55ms"] = CGFloat(closing)
        try save("closing", crop: crop)
        try click(toggle)
        guard renderer.disclosureHeight == closing else { throw GalleryError.failed("Discontinuous reversal") }
        renderer.advanceDisclosure(by: 0.22)
        let nested = crop.insetBy(dx: 0, dy: -12).offsetBy(dx: 0, dy: 12)
        try save("reopened", crop: crop)
        try press("Read shortcut-groups.ts")
        renderer.advanceDisclosure(by: 0.055)
        try save("nested-opening", crop: nested)
        renderer.advanceDisclosure(by: 0.165)
        try save("nested", crop: nested)
        try press("Read shortcut-groups.ts")
        renderer.advanceDisclosure(by: 0.055)
        try save("nested-closing", crop: nested)
        view.applyMotionPreference(true)
        try save("paused", crop: crop)
        try click(toggle)
        guard !renderer.revealing, scene.state.paused == 0 else {
            throw GalleryError.failed("Reduce Motion should settle the disclosure without pausing playback")
        }
        try save("reduced", crop: crop)
        try checkRenderedRows(headerHeight: toggle.bounds.maxY - crop.minY)
    }

    // Compare the same pixels within this run. A correct height with a missing Metal clip must fail.
    private func checkRenderedRows(headerHeight: CGFloat) throws {
        func row(_ number: Int, _ frame: String) throws -> Data {
            let file = destination.appendingPathComponent(frame + ".png")
            let y = headerHeight + 30 * CGFloat(number - 1)
            let area = CGRect(x: 40, y: 2 * y + 4, width: 800, height: 52)
            guard let crop = NSBitmapImageRep(data: try Data(contentsOf: file))?.cgImage?.cropping(to: area),
                let data = NSBitmapImageRep(cgImage: crop).representation(using: .png, properties: [:])
            else { throw GalleryError.failed("Missing motion frame " + frame) }
            return data
        }
        let first = try row(1, "expanded")
        let last = try row(3, "reduced")
        guard try row(1, "reduced") != first, try row(3, "expanded") != last,
            try row(2, "opening") != row(2, "closing")
        else { throw GalleryError.failed("No visible transition") }
        for frame in ["opening", "closing"] {
            guard try row(1, frame) == first, try row(3, frame) == last else {
                throw GalleryError.failed("Rows overlap in " + frame)
            }
        }
    }
}
