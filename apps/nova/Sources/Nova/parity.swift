import AppKit

@MainActor enum Parity {
    static var profile: String { "chat.haus.nova.fixture." + CommandLine.arguments[5].dropFirst(5) }
    static var preferences: UserDefaults { UserDefaults(suiteName: profile)! }
    static var foreground: Bool { CommandLine.arguments.last == "--foreground" }
    static var sending: Bool { CommandLine.arguments[2] == "send" }
    struct Failure: Error { let reason: String }
    struct Row: Codable {
        let id: String
        let sequence: Int
        let content: String
    }
    struct Report: Encodable {
        let chatId: String
        let messages: [Row]
    }

    static func port() throws -> UInt16 {
        let args = CommandLine.arguments
        let env = ProcessInfo.processInfo.environment
        guard args.count == (foreground ? 8 : 7), args[1] == "--parity",
            ["tabs", "sidebar", "restore"].contains(args[2]) == foreground,
            ["send", "read", "tabs", "panes", "sidebar", "restore", "home", "commands"].contains(args[2]),
            env["NODE_ENV"] == "test", env["HAUS_DEV_STACK"] == "1",
            let run = env["HAUS_E2E_RUN_ID"], !run.isEmpty,
            let port = UInt16(args[3]), args[3] == env["HAUS_SERVER_PORT"],
            args[4].hasPrefix("Electron "), UUID(uuidString: String(args[4].dropFirst(9))) != nil,
            args[5].hasPrefix("Nova "), UUID(uuidString: String(args[5].dropFirst(5))) != nil,
            args[6]
                == Bundle.main.bundleURL.deletingLastPathComponent()
                .appendingPathComponent("parity/\(run)").path
        else { throw Failure(reason: "Expected the isolated Haus E2E harness") }
        return port
    }

    static func run(_ surface: Surface) async throws {
        let args = CommandLine.arguments
        let markers = [args[4], args[5]]
        let output = URL(fileURLWithPath: args[6])
        if args[2] == "commands" { return try await commands(surface, output: output) }
        if args[2] == "home" {
            return try await home(surface, prompt: args[5], output: output)
        }
        try await wait("Open #all") { surface.buttons.contains { $0.title == "#all" } }
        if args[2] == "sidebar" || args[2] == "restore" {
            let folder = "Studio " + args[5].dropFirst(5).prefix(8)
            return try await sidebar(
                surface, folder: String(folder), restore: args[2] == "restore", output: output)
        }
        try press("#all", in: surface)
        let client = surface.scene.client
        try await wait("Subscribe and finish the initial read") {
            client.connection == .live && !client.isReading && client.messages != nil
        }
        guard let chat = client.selected, chat.isAll, surface.window != nil else {
            throw Failure(reason: "Missing #all window")
        }
        if args[2] == "panes" {
            return try await panes(
                surface, draft: args[4], marker: String(args[5].dropFirst(5)), output: output)
        }
        if args[2] == "tabs" {
            return try await tabs(surface, chatID: chat.id, draft: args[4], incoming: args[5], output: output)
        }
        if sending {
            try chat.id.write(to: output.appendingPathComponent("ready"), atomically: true, encoding: .utf8)
            try await wait("Receive the live Electron message") {
                visible(in: surface, matching: markers).map(\.content) == [markers[0]]
            }
            try type(markers[1], in: surface)
            try press("Send", in: surface)
        }
        try await wait("Read both messages once, in order") {
            visible(in: surface, matching: markers).map(\.content) == markers
        }
        try await wait("Wait for the send receipt") { !client.draft.sending }
        guard surface.editor.stringValue.isEmpty else {
            throw Failure(reason: "Unexpected draft after delivery or relaunch")
        }
        try capture(surface, to: output.appendingPathComponent(sending ? "nova-dark.png" : "nova.png"))
        if !sending {
            let report = Report(chatId: chat.id, messages: visible(in: surface, matching: markers))
            try JSONEncoder().encode(report).write(to: output.appendingPathComponent("nova.json"))
        }
    }

    static func capture(_ surface: Surface, to url: URL) throws {
        let png = try surface.renderer.snapshot(
            surface.scene, time: surface.time,
            overlays: [surface.transcript.scroll, surface.editor, surface.promptScroll, surface.commands])
        try png.write(to: url)
    }

    static func clickComposerPadding(_ rect: CGRect, in surface: Surface) throws {
        guard let window = surface.window, window.makeFirstResponder(nil),
            surface.editor.currentEditor() == nil, window.firstResponder !== surface.prompt
        else { throw Failure(reason: "Composer still focused before padding click") }
        let padding = CGPoint(x: rect.midX, y: rect.minY - 5)
        guard surface.hitTest(surface.convert(padding, to: surface.superview)) === surface,
            let click = NSEvent.mouseEvent(
                with: .leftMouseDown, location: surface.convert(padding, to: nil), modifierFlags: [],
                timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber,
                context: nil, eventNumber: 0, clickCount: 1, pressure: 1)
        else { throw Failure(reason: "Composer padding is unreachable") }
        surface.mouseDown(with: click)
    }

    static func type(_ text: String, in surface: Surface) throws {
        try clickComposerPadding(surface.editor.frame, in: surface)
        guard let field = surface.editor.currentEditor() as? NSTextView else {
            throw Failure(reason: "No field editor for the composer")
        }
        guard field.string.isEmpty else { throw Failure(reason: "Expected an empty composer") }
        field.insertText(text, replacementRange: field.selectedRange())
        guard field.string == text && surface.client.draft.text == text else {
            throw Failure(reason: "Unexpected input in the isolated composer")
        }
    }

    static func target(_ name: String, in surface: Surface) throws -> TargetButton {
        guard let button = surface.buttons.first(where: { $0.title == name }),
            button.isEnabled,
            surface.hitTest(
                surface.convert(CGPoint(x: button.frame.midX, y: button.frame.midY), to: surface.superview))
                === button
        else { throw Failure(reason: "Missing or occluded control \(name)") }
        return button
    }

    static func press(_ name: String, in surface: Surface, modifiers: NSEvent.ModifierFlags = []) throws {
        let button = try target(name, in: surface)
        guard !modifiers.isEmpty, let window = button.window else { return button.performClick(nil) }
        func event(_ kind: NSEvent.EventType) throws -> NSEvent {
            let point = surface.convert(CGPoint(x: button.frame.midX, y: button.frame.midY), to: nil)
            guard
                let click = NSEvent.mouseEvent(
                    with: kind, location: point, modifierFlags: modifiers,
                    timestamp: ProcessInfo.processInfo.systemUptime,
                    windowNumber: window.windowNumber, context: nil, eventNumber: 0, clickCount: 1,
                    pressure: 1)
            else { throw Failure(reason: "Could not click " + name) }
            return click
        }
        NSApp.postEvent(try event(.leftMouseUp), atStart: true)
        window.sendEvent(try event(.leftMouseDown))
    }

    static func visible(in surface: Surface, matching markers: [String]) -> [Row] {
        let view = surface.transcript.view
        guard let window = view.window, !view.isHiddenOrHasHiddenAncestor else { return [] }
        return surface.transcript.ranges.compactMap { range, message in
            let content = (view.string as NSString).substring(with: range)
            guard markers.contains(content) else { return nil }
            let rect = view.firstRect(forCharacterRange: range, actualRange: nil)
            let local = view.convert(window.convertFromScreen(rect), from: nil)
            guard !local.isEmpty, view.visibleRect.contains(local) else { return nil }
            return Row(id: message.id, sequence: message.sequence, content: content)
        }
    }

    static func wait(_ goal: String, until done: () -> Bool) async throws {
        let deadline = ContinuousClock.now + .seconds(10)
        while !done() {
            guard ContinuousClock.now < deadline else { throw Failure(reason: goal) }
            try await Task.sleep(for: .milliseconds(50))
        }
    }
}
