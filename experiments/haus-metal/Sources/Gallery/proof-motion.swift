import AppKit

extension Proof {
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
