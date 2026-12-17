import AppKit

extension Proof {
    func find(_ name: String) throws -> Command {
        guard let control = scene.controls.first(where: { $0.title == name || $0.id == name })
        else { throw GalleryError.failed("Missing control \(name) on \(scene.current.title)") }
        return control
    }

    func drive(_ steps: [String]) throws {
        try save("00-start")
        for (i, step) in steps.enumerated() {
            if step.hasPrefix("@") {
                try key(step)
                try save(String(format: "%02d-key", i + 1))
                continue
            }
            let pair = step.split(separator: "=", maxSplits: 1)
            guard let key = pair.first else { throw GalleryError.failed(step) }
            let control = try find(String(key))
            if pair.count == 2 {
                guard control.action == .amount, let value = Double(pair[1]), (0...100).contains(value)
                else { throw GalleryError.failed(step) }
                let width = control.bounds.width
                try click(control, fraction: (7 + (width - 14) * value / 100) / width)
                guard scene.state.amount == Int32(value.rounded()) else { throw GalleryError.failed(step) }
            } else {
                try click(control)
            }
            try save(String(format: "%02d-step", i + 1))
        }
        print("Available controls", scene.controls.map(\.title))
    }

    func key(_ name: String) throws {
        let keys: [String: UInt16] = [
            "@tab": 48, "@back": 48, "@right": 124, "@left": 123, "@space": 49, "@enter": 36, "@escape": 53,
        ]
        guard let code = keys[name],
            let event = NSEvent.keyEvent(
                with: .keyDown, location: .zero,
                modifierFlags: name == "@back" ? .shift : [], timestamp: 0, windowNumber: 0, context: nil,
                characters: "", charactersIgnoringModifiers: "", isARepeat: false, keyCode: code)
        else {
            throw GalleryError.failed(name)
        }
        view.keyDown(with: event)
        print("Key", name, scene.focus ?? "canvas")
    }

    func verify() throws {
        try click(find("Presence"))
        try key("@right")
        guard scene.state.variant == 1 else { throw GalleryError.failed("Variant navigation") }
        try key("@back")
        try key("@enter")
        guard scene.state.variant == 3 else { throw GalleryError.failed("Reverse tab") }
        try key("@escape")
        let before = scene.animated
        try key("@space")
        guard scene.animated != before else { throw GalleryError.failed("Pause") }
        try key("@space")
        try click(find("Reset"))
        for theme in ["dark", "light"] {
            if theme == "light" { try click(find("Change theme")) }
            for page in scene.pages {
                try click(page)
                guard scene.current.title == page.title else { throw GalleryError.failed(page.title) }
                try save("\(page.title)-\(theme)")
                if page.title == "Buttons" && scene.animated { throw GalleryError.failed("Idle scheduling") }
                let variants = scene.controls.filter { $0.action == .variant }
                guard !variants.isEmpty else { throw GalleryError.failed("No variants") }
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
            try click(find("Agent notifications"))
            guard scene.state.toggle == 0 else { throw GalleryError.failed("Switch") }
        }
        for size in [CGSize(width: 1080, height: 800), CGSize(width: 1440, height: 960)] {
            view.setFrameSize(size)
            scene.resize(size)
            for page in scene.pages {
                try click(page)
                try validateControls()
            }
        }
        try click(find("Presence"))
        try save("Wide")
        print("Verified \(scene.pages.count) pages, both themes and responsive layout")
    }

    func validateControls() throws {
        var keys = Set<String>()
        for control in scene.controls {
            let rect = control.bounds
            guard keys.insert(control.id).inserted,
                CGRect(origin: .zero, size: scene.size).contains(rect),
                scene.hit(CGPoint(x: rect.midX, y: rect.midY))?.id == control.id
            else {
                throw GalleryError.failed("Unreachable or duplicate \(control.id) on \(scene.current.title)")
            }
        }
    }
}
