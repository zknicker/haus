import AppKit
import HausKit

extension Parity {
    private struct ComposerCapture: Decodable {
        let width: CGFloat
        let samples: [Int]
        let draft: String
    }

    private struct ComposerFrame: Encodable {
        let height, width, radius, roundness, attachRadius, attachRoundness, sendRadius, sendRoundness: CGFloat
        let textX, textY, attachX, attachY, sendX, sendY: CGFloat
    }

    static func composer(_ surface: Surface, _ data: Data, output: URL) async throws -> any Encodable {
        let spec = try JSONDecoder().decode(ComposerCapture.self, from: data)
        let editor = surface.editor
        guard let window = surface.window, surface.scene.items.contains(where: { $0.type == .composer }),
            (400...1500).contains(spec.width), spec.samples.first == 0, spec.samples.last == 300,
            spec.samples.count <= 31, spec.samples == spec.samples.sorted() else {
            throw Failure(reason: "Invalid composer capture")
        }
        var size = surface.bounds.size
        // The sidebar flexes with window width until reaching its maximum.
        for _ in 0..<5 {
            guard let shell = surface.scene.items.first(where: { $0.type == .composer }) else {
                throw Failure(reason: "Missing chat composer")
            }
            let delta = spec.width - shell.bounds.width
            if abs(delta) < 0.5 { break }
            size.width += delta
            window.setContentSize(size)
            surface.refresh()
        }
        try type(spec.draft, in: surface)
        let compact = try captureComposer(surface, path: output.appendingPathComponent("nova-single.png"))
        surface.manualComposerMotion = true
        defer { surface.manualComposerMotion = false }
        try chatKey(editor, 36, flags: .shift)
        guard editor.string == spec.draft + "\n", surface.renderer.composer.active else {
            throw Failure(reason: "Shift-Return left the composer at \(editor.string.debugDescription), height \(surface.scene.editorHeight)")
        }
        let grow = try recordComposer(surface, times: spec.samples, name: "expand", output: output)
        editor.deleteBackward(nil)
        let shrink = try recordComposer(surface, times: spec.samples, name: "collapse", output: output)
        guard editor.string == spec.draft, let last = shrink.last, last.height == compact.height,
            !surface.renderer.composer.active else { throw Failure(reason: "Deleting the line break left an expanded editor") }

        try commandReturn(editor, window: window)
        surface.advanceComposer(by: 0.045)
        let partial = try captureComposer(surface, path: output.appendingPathComponent("nova-interrupted.png"))
        editor.deleteBackward(nil)
        let reversed = try captureComposer(surface, path: output.appendingPathComponent("nova-reversed.png"))
        guard partial.height > compact.height, partial.height < grow.last!.height,
              partial.height == reversed.height, partial.textX == reversed.textX, partial.textY == reversed.textY else {
            throw Failure(reason: "Reversing the transition jumped \(partial) to \(reversed)")
        }
        surface.advanceComposer(by: ComposerMotion.duration)
        surface.manualComposerMotion = false
        try commandReturn(editor, window: window)
        guard editor.string == spec.draft + "\n", editor.selectedRange().location == spec.draft.utf16.count + 1,
            !surface.renderer.composer.active else {
            throw Failure(reason: "Command-Return or the no-motion path failed")
        }
        let instant = try captureComposer(surface, path: output.appendingPathComponent("nova-instant.png"))
        editor.insertText("Second line", replacementRange: editor.selectedRange())
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        let lines = try verifyComposerEditing(surface, originalWidth: size.width, output: output)
        try await profileComposer(surface, output: output)
        if ProcessInfo.processInfo.environment["NOVA_LIVE_PACING"] == "1" {
            try await ComposerPacing().record(surface, window: window, output: output)
        }
        return ["expand": grow, "collapse": shrink, "instant": [instant], "compact": [compact], "lines": lines]
    }

    private static func commandReturn(_ editor: KitEditor, window: NSWindow) throws {
        guard let event = NSEvent.keyEvent(with: .keyDown, location: .zero, modifierFlags: .command,
            timestamp: ProcessInfo.processInfo.systemUptime, windowNumber: window.windowNumber, context: nil,
            characters: "\r", charactersIgnoringModifiers: "\r", isARepeat: false, keyCode: 36),
            window.performKeyEquivalent(with: event) else { throw Failure(reason: "Command-Return was lost before TextKit") }
    }

    private static func recordComposer(_ surface: Surface, times: [Int], name: String, output: URL) throws -> [ComposerFrame] {
        var previous = 0
        return try times.map { ms in
            surface.advanceComposer(by: Float(ms - previous) / 1000)
            previous = ms
            let path = output.appendingPathComponent("nova-\(name)-\(ms).png")
            return try captureComposer(surface, path: path)
        }
    }

    private static func captureComposer(_ surface: Surface, path: URL? = nil) throws -> ComposerFrame {
        let scene = surface.scene
        guard let shell = scene.items.first(where: { $0.type == .composer }),
            let add = surface.buttons.first(where: { scene.controls[$0.tag].action == .attach }),
            let send = surface.buttons.first(where: { scene.controls[$0.tag].action == .send }),
            surface.window?.firstResponder === surface.editor else {
            throw Failure(reason: "Lost composer controls or first responder during layout")
        }
        let b = shell.bounds
        let e = surface.editorScroll.frame
        guard abs(surface.editor.visibleRect.minY) < 1 else {
            throw Failure(reason: "First line clipped at \(surface.editor.visibleRect) in \(e)")
        }
        for button in [add, send] {
            let center = CGPoint(x: button.bounds.midX, y: button.bounds.midY)
            guard button.isEnabled, surface.hitTest(button.convert(center, to: surface.superview)) === button,
                button.frame == scene.controls[button.tag].bounds, button.accessibilityLabel() == button.title else {
                throw Failure(reason: "Unreachable \(button.title) during composer playback at \(button.frame)")
            }
        }
        if let path {
            let crop = CGRect(x: b.minX - 6, y: b.maxY - 140, width: b.width + 12, height: 146)
            let png = try surface.renderer.snapshot(scene, time: surface.time, overlays: [surface.editorScroll], crop: crop)
            try png.write(to: path)
        }
        let submit = scene.controls[send.tag]
        let attach = scene.controls[add.tag]
        return ComposerFrame(height: b.height, width: b.width, radius: CGFloat(shell.radius),
            roundness: CGFloat(surface.renderer.composer.curve),
            attachRadius: CGFloat(attach.radius), attachRoundness: CGFloat(attach.curve),
            sendRadius: CGFloat(submit.radius), sendRoundness: CGFloat(submit.curve),
            textX: e.minX-b.minX, textY: b.maxY-e.minY, attachX: add.frame.minX-b.minX,
            attachY: b.maxY-add.frame.maxY, sendX: b.maxX-send.frame.maxX, sendY: b.maxY-send.frame.maxY)
    }

    private static func verifyComposerEditing(_ surface: Surface, originalWidth: CGFloat, output: URL) throws -> [ComposerFrame] {
        let editor = surface.editor
        func fill(_ text: String) {
            editor.insertText(text, replacementRange: NSRange(location: 0, length: editor.string.utf16.count))
        }
        fill("A💡B")
        editor.breakUndoCoalescing()
        editor.undoManager?.removeAllActions()
        editor.setSelectedRange(NSRange(location: 1, length: 2))
        try chatKey(editor, 36, flags: .shift)
        guard editor.string == "A\nB", editor.selectedRange() == NSRange(location: 2, length: 0),
            let history = editor.undoManager else { throw Failure(reason: "Newline did not replace selected text") }
        history.undo()
        guard editor.string == "A💡B" else { throw Failure(reason: "Undo failed across a composer resize: \(editor.string.debugDescription)") }
        fill("Line 1")
        var lines = [try captureComposer(surface)]
        for i in 2...7 {
            try chatKey(editor, 36, flags: .shift)
            editor.insertText("Line \(i)", replacementRange: editor.selectedRange())
            lines.append(try captureComposer(surface))
        }
        let short = String(repeating: "wrap this ", count: 14)
        fill(short)
        let selection = NSRange(location: 5, length: 4)
        editor.setSelectedRange(selection)
        let compact = surface.scene.editorHeight
        surface.setFrameSize(.init(width: 720, height: surface.bounds.height))
        surface.refresh()
        guard compact == 0 && surface.scene.editorHeight > 0 else { throw Failure(reason: "Resizing missed a soft wrap") }
        surface.setFrameSize(.init(width: originalWidth, height: surface.bounds.height))
        surface.refresh()
        guard surface.scene.editorHeight == 0, editor.selectedRange() == selection else {
            throw Failure(reason: "Increasing width did not collapse the editor with its selection intact")
        }
        fill((1...49).map { "Line \($0)" }.joined(separator: "\n"))
        editor.scrollRangeToVisible(editor.selectedRange())
        guard editor.visibleRect.minY > 0 && editor.visibleRect.height < surface.bounds.height * 0.55 else {
            throw Failure(reason: "Long input did not leave room for the transcript")
        }
        try capture(surface, to: output.appendingPathComponent("nova-long.png"))
        surface.manualComposerMotion = true
        fill("")
        try disabledSend(surface, after: 0.045, path: output.appendingPathComponent("nova-clearing.png"))
        try disabledSend(surface, after: ComposerMotion.duration, path: output.appendingPathComponent("nova-cleared.png"))
        guard editor.visibleRect.minY == 0, surface.scene.editorHeight == 0 else {
            throw Failure(reason: "Empty input retained old scroll position")
        }
        return lines
    }

    private static func disabledSend(_ surface: Surface, after delay: Float, path: URL) throws {
        surface.advanceComposer(by: delay)
        guard let send = surface.scene.controls.first(where: { $0.action == .send && $0.type == .disabled }),
            surface.renderer.composer.active == (delay < ComposerMotion.duration) else {
            throw Failure(reason: "Clearing a long draft did not collapse with Send disabled")
        }
        let png = try surface.renderer.snapshot(surface.scene, time: surface.time, crop: send.bounds)
        try png.write(to: path)
    }
}
