import AppKit
import Bridge
import MetalKit

enum LabError: Error { case noDevice, invalidPort, frameFailed, invalidMode }

@MainActor final class Surface: MTKView, MTKViewDelegate {
  let renderer: Renderer
  let app: Workbench
  private var link: CADisplayLink?
  var draws = 0
  var check: WindowCheck?
  var elapsed: Float = 0
  var last = CACurrentMediaTime()

  init(renderer: Renderer, app: Workbench) {
    self.renderer = renderer
    self.app = app
    super.init(frame: NSRect(x: 0, y: 0, width: 1080, height: 700), device: renderer.device)
    delegate = self
    wantsLayer = true
    isPaused = true
    if NSWorkspace.shared.accessibilityDisplayShouldReduceMotion { app.workspace.paused = 1 }
    app.changed = { [weak self] in self?.refresh() }
    refresh()
  }

  required init(coder: NSCoder) { fatalError("No storyboard") }

  func refresh() {
    link?.isPaused = app.workspace.paused != 0
    if window != nil { draw() }
  }

  override func viewDidMoveToWindow() {
    super.viewDidMoveToWindow()
    link?.invalidate()
    guard window != nil else { return }
    let display = displayLink(target: self, selector: #selector(tick))
    display.preferredFrameRateRange = CAFrameRateRange(minimum: 30, maximum: 120, preferred: 120)
    display.add(to: .main, forMode: .common)
    link = display
    refresh()
  }

  @objc private func tick() {
    draw()
  }

  func mtkView(_ view: MTKView, drawableSizeWillChange size: CGSize) {}

  func draw(in view: MTKView) {
    draws += 1
    guard currentRenderPassDescriptor != nil, let drawable = currentDrawable else { return }
    let now = CACurrentMediaTime()
    if app.workspace.paused == 0 { elapsed += Float(min(0.1, now - last)) }
    last = now
    if let check {
      drawable.addPresentedHandler { frame in
        let time = frame.presentedTime
        Task { @MainActor in check.presented(at: time) }
      }
    }
    renderer.draw(app, into: drawable.texture, time: elapsed, drawable: drawable)
  }

  override func scrollWheel(with event: NSEvent) {
    let delta = -event.scrollingDeltaY * (event.hasPreciseScrollingDeltas ? 1 : 24)
    haus_scroll(&app.workspace, Float(event.locationInWindow.x), Float(delta))
    refresh()
  }

  override func mouseDown(with event: NSEvent) {
    let point = convert(event.locationInWindow, from: nil)
    app.click(x: Float(point.x), y: Float(isFlipped ? point.y : bounds.height - point.y))
  }
}

@MainActor final class WindowDelegate: NSObject, NSWindowDelegate {
  func windowWillClose(_ notification: Notification) { NSApp.terminate(nil) }
}

let args = CommandLine.arguments
let port = ProcessInfo.processInfo.environment["HAUS_LAB_PORT"].flatMap(UInt16.init)
let live = args.contains("--local")
guard !live || (!args.contains("--bench") && !args.contains("--smoke")) else {
  throw LabError.invalidMode
}
let model = Workbench(demo: !live, swiftLayout: args.contains("--swift"))
if live {
  guard let port, port > 0 else { throw LabError.invalidPort }
  let server = LocalServer(port: port, app: model)
  Task {
    do { try await server.run() } catch {
      model.status = .unavailable
      model.changed()
      print(error)
    }
  }
}
if args.contains("--probe") {
  guard live else { throw LabError.invalidPort }
  model.changed = {
    if model.status == .live && !model.titles.isEmpty {
      print("Read \(model.titles.count) chats and \(model.rows.count) messages")
      exit(0)
    }
  }
  Task {
    do { try await Task.sleep(for: .seconds(10)) } catch { exit(1) }
    print(model.status)
    exit(1)
  }
  RunLoop.main.run()
}
let renderer = try Renderer()
if args.contains("--bench") {
  try benchmark(renderer, model)
  exit(0)
}
let application = NSApplication.shared
application.setActivationPolicy(.regular)
let menu = NSMenu()
let appMenu = NSMenu()
let appItem = menu.addItem(withTitle: "Haus Metal Lab", action: nil, keyEquivalent: "")
appItem.submenu = appMenu
appMenu.addItem(
  withTitle: "Quit Haus Metal Lab", action: #selector(NSApplication.terminate(_:)),
  keyEquivalent: "q")
application.mainMenu = menu
let surface = Surface(renderer: renderer, app: model)
let window = NSWindow(
  contentRect: surface.bounds, styleMask: [.titled, .closable, .miniaturizable],
  backing: .buffered, defer: false)
let delegate = WindowDelegate()
window.delegate = delegate
window.title = "Haus   /   Metal Lab"
window.contentView = surface
window.center()
window.makeKeyAndOrderFront(nil)
application.activate()
if args.contains("--smoke") {
  let check = WindowCheck()
  surface.check = check
  Task {
    do {
      try await check.run(surface)
      exit(0)
    } catch {
      print(error)
      exit(1)
    }
  }
}
application.run()
