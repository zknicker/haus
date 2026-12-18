import AppKit
import MetalKit

// The ordinary comparison stays hidden. Only --live-pacing orders this window onscreen.
@MainActor final class ComposerPacing: NSObject {
    private struct Sample: Encodable {
        let drawStartMs: Double
        let widthPixels: Int
        var presentedMs: Double?
    }

    private struct Report: Encodable {
        let maximumFPS: Int
        let scale: CGFloat
        let resizeSteps: Int
        var phases: [String: [Sample]] = [:]
    }

    private var samples: [Sample] = []
    private var pending = 0
    private var start = 0.0
    private weak var window: NSWindow?
    private let steps = 32
    private var resizeStep = 0

    func record(_ surface: Surface, window: NSWindow, output: URL) async throws {
        guard !NSWorkspace.shared.accessibilityDisplayShouldReduceMotion else {
            throw Parity.Failure(reason: "Live composer motion is disabled by Reduce Motion")
        }
        self.window = window
        window.ignoresMouseEvents = true
        window.title = "Haus Nova · Display check"
        window.setContentSize(.init(width: 960, height: 560))
        window.center()
        window.orderFrontRegardless()
        defer {
            surface.observeDrawable = nil
            window.orderOut(nil)
        }
        try await Parity.wait("Nova window is occluded") { window.occlusionState.contains(.visible) }
        guard let screen = window.screen, window.firstResponder === surface.editor else {
            throw Parity.Failure(reason: "Missing display or editor")
        }
        var report = Report(maximumFPS: screen.maximumFramesPerSecond, scale: window.backingScaleFactor,
                            resizeSteps: steps)
        for name in ["expand", "collapse", "resize"] {
            samples = []
            start = CACurrentMediaTime()
            surface.observeDrawable = { [weak self] drawable in self?.observe(drawable) }
            if name == "resize" {
                let link = window.displayLink(target: self, selector: #selector(resize))
                link.add(to: .main, forMode: .common)
                defer { link.invalidate() }
                try await Parity.wait("Display link stalled during resize") { resizeStep == steps }
                try await Parity.wait("Final window size never submitted") {
                    samples.last?.widthPixels == Int(960 * report.scale) && pending == 0
                }
            } else {
                if name == "expand" { try Parity.chatKey(surface.editor, 36, flags: .shift) }
                else { surface.editor.deleteBackward(nil) }
                guard surface.renderer.composer.active else {
                    throw Parity.Failure(reason: "Live composer failed to start " + name)
                }
                try await Parity.wait("Live composer failed to settle") { !surface.renderer.composer.active }
            }
            surface.observeDrawable = nil
            try await Parity.wait("Missing Metal presentation callback") { self.pending == 0 }
            report.phases[name] = samples
            try JSONEncoder().encode(report).write(to: output.appendingPathComponent("nova-pacing.json"))
            let shown = samples.filter { $0.presentedMs != nil }
            guard window.occlusionState.contains(.visible), window.screen === screen, shown.count > 1 else {
                throw Parity.Failure(reason: "Insufficient displayed frames for " + name)
            }
            if name == "resize" {
                let finalWidth = Int(960 * report.scale)
                let widths = shown.map(\.widthPixels)
                guard widths.last == finalWidth, let minimum = widths.min(),
                    let turn = widths.firstIndex(of: minimum), turn > 0,
                    widths.dropFirst(turn + 1).contains(where: { $0 > minimum && $0 < finalWidth }) else {
                    throw Parity.Failure(reason: "Resize must display shrinking, growing and restored widths")
                }
            }
        }
    }

    @objc private func resize() {
        guard resizeStep < steps else { return }
        resizeStep += 1
        let offset = min(resizeStep, steps - resizeStep) * 8
        window?.setContentSize(.init(width: CGFloat(960 - offset), height: 560))
    }

    private func observe(_ drawable: CAMetalDrawable) {
        let index = samples.count
        samples.append(Sample(drawStartMs: (CACurrentMediaTime() - start) * 1000, widthPixels: drawable.texture.width))
        pending += 1
        drawable.addPresentedHandler { [weak self] frame in
            let time = frame.presentedTime
            Task { @MainActor in
                guard let self else { return }
                // A zero timestamp means this drawable never reached the screen.
                if time > 0 { self.samples[index].presentedMs = (time - self.start) * 1000 }
                self.pending -= 1
            }
        }
    }
}
