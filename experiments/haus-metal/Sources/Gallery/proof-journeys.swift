import AppKit

extension Proof {
    func find(_ selector: String) throws -> Command {
        let parts = selector.split(separator: ":", maxSplits: 1)
        let prefix = parts.count == 2 ? String(parts[0]) : ""
        let name = ["page", "variant", "control"].contains(prefix) ? String(parts[1]) : selector
        if prefix != "control" && prefix != "variant", let page = scene.pages.first(where: { $0.title == name }) {
            scene.reveal(page)
            if let visible = scene.visiblePages.first(where: { $0.value == page.value }) { return visible }
        }
        let matches = scene.controls.filter { $0.title == name || $0.id == name }
        if prefix != "variant" && prefix != "page",
            let control = matches.first(where: {
                ![Action.variant, .choose, .open].contains($0.action)
            })
        {
            return control
        }
        if prefix != "control" && prefix != "page", let variant = matches.first(where: { $0.action == .variant }) {
            return variant
        }
        if prefix != "page" && prefix != "variant", let choice = matches.first(where: { $0.action == .choose }) {
            return choice
        }
        throw GalleryError.failed("Missing \(selector) on \(scene.current.title)")
    }

    func drive(_ steps: [String]) throws {
        try save("00-start")
        for (i, step) in steps.enumerated() {
            if step.hasPrefix("@type=") {
                guard let field = view.window?.firstResponder as? NSTextView, field.isEditable else {
                    throw GalleryError.failed("Focus a field before typing")
                }
                try insert(String(step.dropFirst(6)), editor: field)
            } else if step.hasPrefix("@") {
                try key(step)
            } else if let split = step.range(of: "=>") {
                try choose(find(String(step[..<split.lowerBound])), String(step[split.upperBound...]))
            } else if let split = step.firstIndex(of: "=") {
                let control = try find(String(step[..<split]))
                guard control.semanticRole == .slider, let value = Double(step[step.index(after: split)...]),
                    (0...100).contains(value)
                else { throw GalleryError.failed(step) }
                if control.action == .amount {
                    let width = control.bounds.width
                    try click(control, fraction: (7 + (width - 14) * value / 100) / width)
                    let steps = scene.settingsSlider(control)?.steps ?? 100
                    let stop = (Int32(value.rounded()) * steps + 50) / 100
                    guard scene.state.amount == (stop * 100 + steps / 2) / steps else { throw GalleryError.failed(step) }
                } else {
                    try click(control, fraction: min(value / 100, 0.99999))
                }
            } else {
                try press(step)
            }
            try validateControls()
            view.renderer.finishDisclosure()
            try save(String(format: "%02d-step", i + 1))
        }
        print("Available controls", scene.controls.map(\.title))
    }

    func key(_ name: String) throws {
        let keys: [String: (UInt16, String)] = [
            "@backspace": (51, "\u{7F}"), "@delete": (117, "\u{F728}"),
            "@home": (115, "\u{F729}"), "@end": (119, "\u{F72B}"), "@d": (2, "d"), "@p": (35, "p"), "@s": (1, "s"),
            "@i": (34, "i"), "@n": (45, "n"),
            "@1": (18, "1"), "@2": (19, "2"), "@up": (126, "\u{F700}"), "@down": (125, "\u{F701}"),
            "@left": (123, "\u{F702}"), "@right": (124, "\u{F703}"),
            "@tab": (48, "\t"), "@back": (48, "\t"), "@enter": (36, "\r"), "@newline": (36, "\r"),
            "@command-newline": (36, "\r"),
            "@space": (49, " "), "@escape": (53, "\u{1B}"), "@context": (36, "\r"),
        ]
        let modifiers: NSEvent.ModifierFlags =
            name == "@command-newline" ? .command : name == "@context" ? .control :
            ["@back", "@newline"].contains(name) ? .shift : []
        guard let (code, chars) = keys[name], let window = view.window, let responder = window.firstResponder else {
            throw GalleryError.failed(name)
        }
        func make(_ type: NSEvent.EventType) -> NSEvent? {
            NSEvent.keyEvent(
                with: type, location: .zero, modifierFlags: modifiers, timestamp: 0,
                windowNumber: window.windowNumber, context: nil, characters: chars,
                charactersIgnoringModifiers: chars, isARepeat: false, keyCode: code)
        }
        guard let event = make(.keyDown), let release = make(.keyUp) else { throw GalleryError.failed(name) }
        if modifiers.contains(.command) {
            guard window.performKeyEquivalent(with: event) else { throw GalleryError.failed(name) }
        } else { responder.keyDown(with: event) }
        // NSButton activates on the matching key-up, delivered to the same responder.
        if (responder === view && view.keyPress != nil) || (name == "@space" && responder is KitToggle) {
            responder.keyUp(with: release)
        }
        print("Key", name, scene.focus ?? "canvas")
    }

    func verify() throws {
        let groups = Array(CommandLine.arguments.dropFirst(2))
        if !groups.isEmpty {
            let wide = CGSize(width: 1440, height: 960)
            view.setFrameSize(wide)
            scene.resize(wide)
            try interactions(groups)
            return
        }
        try click(find("Presence"))
        try key("@right")
        guard scene.state.variant == 1 else { throw GalleryError.failed("Variant navigation") }
        try key("@back")
        try key("@enter")
        guard scene.focused?.action == .variant && scene.state.variant == 1 else {
            throw GalleryError.failed("Reverse tab")
        }
        try key("@escape")
        let before = scene.animated
        try key("@space")
        guard scene.animated != before else { throw GalleryError.failed("Pause") }
        try key("@space")
        try click(find("Reset"))
        var variantCount = 0
        var actionCount = 0
        var failures = Set<String>()
        for theme in ["dark", "light"] {
            if theme == "light" { try click(find("Change theme")) }
            for page in scene.pages {
                try click(page)
                guard scene.current.title == page.title else { throw GalleryError.failed(page.title) }
                try save("\(page.title)-\(theme)")
                if page.title == "Buttons" && scene.animated { throw GalleryError.failed("Idle scheduling") }
                let variants = scene.controls.filter { $0.action == .variant }
                guard !variants.isEmpty else { throw GalleryError.failed("No variants") }
                if theme == "dark" { variantCount += variants.count }
                for tile in variants {
                    try click(tile)
                    try validateControls()
                    guard scene.state.variant == tile.value else { throw GalleryError.failed(tile.title) }
                }
            }
            try click(find("Presence"))
            try click(find("Listening"))
            try click(find("Ember"))
            try click(find("Show grid"))
            try click(find("2×"))
            try click(find("Intensity"), fraction: 0.5)
            guard scene.state.amount == 50, scene.state.variant == 1, scene.state.toggle == 0,
                scene.state.speed == 2, scene.state.palette == 3
            else { throw GalleryError.failed("Inspector") }
            try save("Listening-\(theme)")
            try click(find("Reset"))
            guard scene.state.amount == 68, scene.state.palette == 0, scene.state.toggle == 1,
                scene.state.variant == 0, scene.state.speed == 1
            else { throw GalleryError.failed("Reset") }
            try click(find("Buttons"))
            try click(find("Continue"))
            _ = try find("Done")
            try click(find("Enabled"))
            guard !scene.controls.contains(where: { $0.action == .trigger }) else {
                throw GalleryError.failed("Disabled")
            }
            try click(find("Selection"))
            try click(find("Notify when needed"))
            guard scene.state.toggle == 0 else { throw GalleryError.failed("Switch") }
        }
        for size in [
            CGSize(width: 1080, height: 700), CGSize(width: 1080, height: 800), CGSize(width: 1440, height: 960),
        ] {
            scene.send(.typeSize, size.height == 700 ? 2 : 0)
            view.setFrameSize(size)
            scene.resize(size)
            if size.height == 800 { try crowdedTask() }
            for page in scene.pages {
                try click(page)
                for tile in scene.controls where tile.action == .variant {
                    if size.height == 700 { try click(tile) }
                    try validateControls()
                    if size.height != 700 { break }
                    actionCount += try exerciseControls(on: tile, failures: &failures)
                }
            }
        }
        if !failures.isEmpty {
            for failure in failures.sorted() { print("Interaction failed", failure) }
            throw GalleryError.failed("\(failures.count) interaction errors")
        }
        try interactions([])
        try click(find("Presence"))
        try save("Wide")
        print(
            "Verified \(scene.pages.count) pages, \(variantCount) variants, \(actionCount) actions, both themes and responsive layout"
        )
    }

    private func interactions(_ groups: [String]) throws {
        let checks: [(String, () throws -> Void)] = [
            ("accessibility", checkAccessibility), ("forms", checkForms), ("controls", checkControlFeedback),
            ("activity", checkUsageAndActivity), ("layout", checkLayouts), ("board", checkWorkBoard),
            ("color", checkColorEditing), ("calendar", checkIssueDueDate), ("browser", checkBrowserAddress),
            ("collections", checkCollections), ("content", checkContent),
            ("overlays", checkOverlays), ("status", checkStatus),
            ("input", checkTextAndMenus), ("tags", checkFilterTags), ("feedback", checkFeedback),
            ("pickers", { try self.checkPickers() }), ("drive", checkDrive),
            ("motion", { var metrics: [String: CGFloat] = [:]; try self.taskMotion(&metrics) }),
            ("menus", checkAnchoredMenus), ("workspace", checkWorkspace), ("selection", checkSelection),
        ]
        let names = checks.map(\.0)
        if let unknown = groups.first(where: { !names.contains($0) }) {
            throw GalleryError.failed("Unknown check \(unknown). Choose from " + names.joined(separator: ", "))
        }
        for (name, verify) in checks where groups.isEmpty || groups.contains(name) {
            try verify()
            print("Passed", name)
        }
        let passed = names.filter { groups.isEmpty || groups.contains($0) }
        try JSONEncoder().encode(passed).write(to: destination.appendingPathComponent("checks.json"))
    }

    func validateControls() throws {
        let palette = Palette(scene)
        for item in scene.items where item.type == .text {
            let width = (item.title as NSString).size(withAttributes: [.font: palette.fonts[Int(item.option)]])
                .width
            if width > item.bounds.width + 1 {
                throw GalleryError.failed(
                    "Truncated label on \(scene.current.title): \(item.title) \(width) > \(item.bounds.width)")
            }
        }
        for item in scene.items where item.type == .symbol {
            if KitGlyph.symbol(item.title, size: CGFloat(item.radius), ink: .black) == nil,
                NSImage(systemSymbolName: item.title, accessibilityDescription: nil) == nil {
                throw GalleryError.failed("Missing symbol \(item.title) on \(scene.current.title)")
            }
        }
        for (id, scroll) in view.readable {
            guard let text = scroll.documentView as? NSTextView, let layout = text.layoutManager,
                let container = text.textContainer
            else { throw GalleryError.failed("Missing text layout \(id)") }
            layout.ensureLayout(for: container)
            let height = layout.usedRect(for: container).height
            if height > scroll.bounds.height + 1, scroll.hasVerticalScroller, text.frame.height >= height,
                scene.modal || (text as? Readable)?.item?.copyContent == .snippet
                    || scene.controls.contains(where: { $0.title == "Show full message" })
            {
                continue
            }
            guard height <= scroll.bounds.height + 1 else {
                throw GalleryError.failed("Clipped text \(id) \(height) > \(scroll.bounds.height)")
            }
        }
        var keys = Set<String>()
        for control in scene.controls {
            let rect = control.bounds
            guard ![.menu, .nativePicker].contains(control.action) || scene.menus[control.id]?.isEmpty == false,
                !control.title.isEmpty, keys.insert(control.id).inserted,
                CGRect(origin: .zero, size: scene.size).contains(rect),
                scene.hit(CGPoint(x: rect.midX, y: rect.midY))?.id == control.id
            else {
                throw GalleryError.failed("Unreachable or duplicate \(control.id) on \(scene.current.title)")
            }
        }
    }
}
