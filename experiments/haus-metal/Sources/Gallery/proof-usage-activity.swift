import AppKit

extension Proof {
    func checkUsageAndActivity() throws {
        try checkUsageChart()
        try checkActivityMotion()
    }

    private func checkUsageChart() throws {
        try open("Usage & charts")
        let month = try findUsageControl("30 days")
        guard month.selected != 0, chartDays.count == 30,
            kpiValues == [13_500_000, 3_637_048, 1_470_300, 698]
        else { throw GalleryError.failed("30-day token totals and cache rate") }
        scene.keyboardNavigation = true
        view.focus(month)
        func rest(on name: String, plotting days: Int, _ message: String) throws {
            guard try scene.focused?.id == findUsageControl(name).id, chartDays.count == days,
                try findUsageControl("30 days").selected != 0
            else { throw GalleryError.failed(message) }
        }
        try key("@left")
        try rest(on: "7 days", plotting: 30, "Left moves focus without changing the range")
        for name in ["@left", "@home", "@end", "@up", "@down"] { try key(name) }
        try rest(on: "7 days", plotting: 30, "The first range clamps and ignores other movement keys")
        try key("@right")
        try key("@right")
        try rest(on: "90 days", plotting: 30, "Right moves focus to the last range")
        for name in ["@right", "@home", "@end", "@up", "@down"] { try key(name) }
        try rest(on: "90 days", plotting: 30, "The last range clamps and ignores other movement keys")
        try key("@left")
        try key("@left")
        try rest(on: "7 days", plotting: 30, "Left returns to the first range")
        try key("@space")
        let week = try findUsageControl("7 days")
        guard scene.focused?.id == week.id, week.selected != 0, chartDays.count == 7,
            kpiValues == [2_610_000, 650_127, 200_600, 730]
        else { throw GalleryError.failed("Space commits the focused range, plot and all four KPIs") }
        try key("@tab")
        guard scene.focused?.id == chartDays.first?.id, scene.state.preview == 1 else {
            throw GalleryError.failed("Range picker should have one Tab stop before the chart")
        }
        try key("@right")
        let day = chartDays[1]
        guard scene.focused?.id == day.id, scene.state.preview == 2, chartTooltipValues == [50_000, 60_000, 80_000],
            view.elements[day.id]?.accessibilityLabel() == day.title
        else { throw GalleryError.failed("Chart keyboard inspection and accessible series values") }
        let last = chartDays[6]
        try hover(last)
        guard scene.state.preview == 7, chartTooltipValues == [110_000, 180_000, 400_000] else {
            throw GalleryError.failed("Hover shows the active bar’s series in reverse stack order")
        }
        try save("Usage week details")
        guard let exit = NSEvent.enterExitEvent(
            with: .mouseExited, location: .zero, modifierFlags: [], timestamp: 0,
            windowNumber: view.window!.windowNumber, context: nil, eventNumber: 1,
            trackingNumber: 0, userData: nil)
        else { throw GalleryError.failed("Chart exit event") }
        view.mouseExited(with: exit)
        guard scene.state.preview == 2, scene.focused?.id == day.id else {
            throw GalleryError.failed("Pointer exit should restore the keyboard inspection")
        }
        try key("@escape")
        guard scene.state.preview == 0, chartTooltipValues.isEmpty, scene.focused?.id == day.id else {
            throw GalleryError.failed("Escape closes day details and preserves focus")
        }
        try hover(chartDays[4])
        guard scene.state.preview == 5, chartTooltipValues.isEmpty else {
            throw GalleryError.failed("An empty day has a date without zero-valued series")
        }
        try click(findUsageControl("90 days"))
        guard scene.state.preview == 0, chartDays.count == 90,
            kpiValues == [41_430_000, 10_785_362, 4_472_300, 708]
        else { throw GalleryError.failed("Changing ranges clears stale daily details") }
        let quarter = try findUsageControl("90 days")
        guard scene.focused?.id == quarter.id else { throw GalleryError.failed("Clicking a range keeps focus") }
        try key("@tab")
        guard scene.focused?.id == chartDays.first?.id else { throw GalleryError.failed("Range has one Tab stop") }
        try key("@back")
        guard scene.focused?.id == quarter.id else { throw GalleryError.failed("Shift-Tab returns to the range") }
        try hover(chartDays[89])
        guard scene.state.preview == 90, chartTooltipValues == [110_000, 180_000, 400_000] else {
            throw GalleryError.failed("The last day remains reachable at the quarter scale")
        }
        try validateControls()
        try save("Usage tooltip " + (scene.light == 0 ? "dark" : "light"))
        try press("Change theme")
        try hover(chartDays[89])
        try save("Usage tooltip " + (scene.light == 0 ? "dark" : "light"))
        try press("Change theme")
    }

    private func checkActivityMotion() throws {
        let wasReduced = scene.reduceMotion
        let wasPaused = scene.state.paused != 0
        view.applyMotionPreference(false)
        defer {
            if wasPaused != (scene.state.paused != 0) { scene.send(.pause) }
            view.applyMotionPreference(wasReduced)
        }
        try open("Activity marks")
        if wasPaused { try press("Play") }
        guard let dots = scene.items.first(where: { $0.type == .shader && $0.option == ActivityMotion.dots }),
            scene.animated,
            let status = view.elements.values.first(where: { $0.accessibilityValue() as? String == "Blippy is typing" }),
            status.accessibilityRole() == .staticText,
            !status.accessibilityPerformPress()
        else { throw GalleryError.failed("A non-interactive typing status owns the dots") }
        let typingCrop = dots.bounds.insetBy(dx: -5, dy: -4)
        try checkActivityFrames("Typing", crop: typingCrop, moves: true, end: 0.63)
        view.applyMotionPreference(true)
        guard !scene.animated, scene.state.paused == 0 else {
            throw GalleryError.failed("Reduce Motion should stop typing motion without pausing playback")
        }
        try checkActivityFrames("Typing reduced", crop: typingCrop, moves: false)
        view.applyMotionPreference(false)
        guard scene.animated else { throw GalleryError.failed("Typing motion did not resume") }
        try checkActivityFrames("Typing resumed", crop: typingCrop, moves: true, end: 0.63)

        try press("Pause")
        view.applyMotionPreference(true)
        try press("Reset")
        guard scene.reduceMotion, !scene.animated, scene.state.paused != 0 else {
            throw GalleryError.failed("Reset should preserve Reduce Motion and manual pause")
        }
        view.applyMotionPreference(false)
        guard !scene.animated, scene.state.paused != 0 else {
            throw GalleryError.failed("Turning off Reduce Motion should preserve manual pause")
        }
        try checkActivityFrames("Typing manually paused", crop: typingCrop, moves: false)
        try press("Play")
        guard scene.animated else { throw GalleryError.failed("Play should end manual pause") }

        try click(findUsageControl("Begin reply"))
        guard let shimmer = scene.items.first(where: { $0.type == .shader && $0.option == ActivityMotion.shimmer }),
            scene.animated,
            !scene.items.contains(where: { $0.type == .readout && $0.title == "Blippy is typing" })
        else { throw GalleryError.failed("The reply clears typing and switches to a live run label") }
        let crop = shimmer.bounds.insetBy(dx: -4, dy: 0)
        try checkActivityFrames("Run shimmer", crop: crop, moves: true)
        try press("Animate activity")
        guard !scene.animated, scene.items.contains(where: { $0.type == .text && $0.title == "Running bun test…" })
        else { throw GalleryError.failed("Disabling playback leaves the run label readable") }
        try checkActivityFrames("Run shimmer off", crop: crop, moves: false)
        try press("Animate activity")
        try press("Running bun test…")
        view.renderer.finishDisclosure()
        guard scene.items.contains(where: { $0.type == .text && $0.title == "Read shortcut-groups.ts" }) else {
            throw GalleryError.failed("Run disclosure should keep the live label’s steps reachable")
        }
        view.applyMotionPreference(true)
        try checkActivityFrames("Run shimmer reduced", crop: crop, moves: false)
        view.applyMotionPreference(false)
        try click(findUsageControl("Complete run"))
        guard !scene.animated,
            scene.controls.contains(where: { $0.title == "Worked for 42s · read 1 file, ran 1 command" })
        else { throw GalleryError.failed("Completion removes motion and preserves the step summary") }
        try save("Activity completed")
    }

    private var chartDays: [Command] {
        scene.controls.filter { $0.action == .peek && $0.semanticRole == .gridCell }
    }

    private var kpiValues: [Int32] {
        scene.items.filter { $0.type == .value }.prefix(4).map(\.value)
    }

    private var chartTooltipValues: [Int32] {
        guard let tooltip = scene.items.last(where: {
            $0.type == .card && $0.ink == Theme.Ink.overlay.rawValue
        }) else { return [] }
        return scene.items.filter { $0.type == .value && tooltip.bounds.contains($0.bounds) }.map(\.value)
    }

    private func findUsageControl(_ name: String) throws -> Command {
        guard let control = scene.controls.first(where: { $0.action == .choose && $0.title == name }) else {
            throw GalleryError.failed("Missing \(name)")
        }
        return control
    }

    private func checkActivityFrames(_ name: String, crop: CGRect, moves: Bool, end: Float = 1.25) throws {
        let a = try view.renderer.snapshot(scene, time: 0.06, crop: crop)
        let b = try view.renderer.snapshot(scene, time: end, crop: crop)
        guard (a != b) == moves else { throw GalleryError.failed("Unexpected animation in \(name)") }
        try a.write(to: destination.appendingPathComponent("\(name)-start.png"))
        try b.write(to: destination.appendingPathComponent("\(name)-later.png"))
    }
}
