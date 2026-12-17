import AppKit
import Bridge

// Sample actual drawable presentations. Skip launch and the pause transition.
@MainActor final class WindowCheck {
  private var frames = [Double]()
  private var observing = true

  func presented(at time: Double) {
    if observing && time > 0 { frames.append(time) }
  }

  func run(_ surface: Surface) async throws {
    let app = surface.app
    if app.workspace.paused != 0 { app.click(x: 980, y: 40) }
    try await Task.sleep(for: .milliseconds(400))
    frames.removeAll()
    app.click(x: 30, y: 164)
    precondition(app.workspace.selected == 1)
    for _ in 0..<120 {
      haus_scroll(&app.workspace, 500, 6)
      try await Task.sleep(for: .milliseconds(12))
    }
    print(
      "Draws", surface.draws, "presentations", frames.count, "visibility",
      surface.window?.occlusionState.rawValue ?? 0, "size", surface.drawableSize)
    observing = false
    precondition(app.workspace.history == 720)
    if frames.count > 2, let first = frames.first, let last = frames.last {
      print("Presented \(frames.count) frames, \(Double(frames.count-1)/(last-first)) fps")
    }
    app.click(x: 980, y: 40)
    precondition(app.workspace.paused == 1)
    try await Task.sleep(for: .milliseconds(250))
    let draws = surface.draws
    try await Task.sleep(for: .milliseconds(500))
    precondition(surface.draws == draws)
    print("Selection, scroll and pause passed")
    guard frames.count > 2 else {
      print("Display cadence unavailable. Run with an active, visible display.")
      throw LabError.frameFailed
    }
  }
}
