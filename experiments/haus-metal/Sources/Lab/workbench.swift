import Bridge
import Foundation

struct Row {
  let identity: String
  let author: String
  let body: String
}

@MainActor final class Workbench {
  var workspace = Workspace()
  var titles: [String] = []
  var rows: [Row] = []
  var status: Connection = .connecting
  var changed: () -> Void = {}
  var select: (Int) -> Void = { _ in }
  let demo: Bool
  let swiftLayout: Bool
  private var levels = [Float](repeating: 0, count: 50)
  private var commands = [Paint](repeating: Paint(), count: 160)

  init(demo: Bool, swiftLayout: Bool) {
    self.demo = demo
    self.swiftLayout = swiftLayout
    if demo {
      titles = (0..<50).map { names[$0 % names.count] + "  /  " + String(format: "%02d", $0 + 1) }
      status = .simulation
      replace([])
    }
  }

  func replace(_ page: [Row]) {
    rows = page
    haus_replace(&workspace, Int32(titles.count), demo ? 100_000 : Int32(rows.count))
    changed()
  }

  func click(x: Float, y: Float) {
    let previous = workspace.selected
    haus_click(&workspace, x, y)
    if workspace.selected != previous {
      replace([])
      select(Int(workspace.selected))
    }
    changed()
  }

  func frame(time: Float, draw: (ArraySlice<Paint>) -> Void) {
    var layout = Layout()
    if swiftLayout {
      layout.firstChat = Int32(workspace.sidebar / 46)
      layout.firstMessage = Int32(workspace.history / 72)
      layout.chatY = 98 + Float(layout.firstChat) * 46 - workspace.sidebar
      layout.messageY = 202 + Float(layout.firstMessage) * 72 - workspace.history
      for i in levels.indices {
        let t: Float = time * 2 + Float(i) * 0.42
        let slow: Float = 0.25 * sinf(t)
        let fast: Float = 0.25 * sinf(t * 2.13)
        levels[i] = 0.5 + slow + fast
      }
    } else {
      haus_layout(&workspace, &layout, time, &levels)
    }
    let capacity = Int32(commands.count)
    let count = haus_scene(&workspace, &layout, levels, &commands, capacity)
    precondition(count <= capacity)
    draw(commands.prefix(Int(count)))
  }

  func label(_ command: Paint) -> String {
    let index = Int(command.index)
    switch command.meaning {
    case .brand: return "Haus"
    case .directory: return demo ? "AGENTS" : "CHATS"
    case .chat: return titles[index]
    case .heading: return titles.isEmpty ? "Haus Server" : titles[index]
    case .status: return status.rawValue
    case .control: return workspace.paused == 0 ? "Ⅱ   Pause FX" : "▷   Play FX"
    case .author, .body:
      let row = demo ? fixture(index) : rows[index]
      return command.meaning == .author ? row.author : row.body
    case .count:
      let engine = swiftLayout ? "Swift" : "Odin"
      let count = demo ? "100,000 simulated messages" : "\(rows.count) recent messages"
      return "\(engine) layout    /    Metal     ·     \(count)"
    case .empty: return "No messages in this view"
    }
  }

  func avatarSeed(_ index: Int) -> Float {
    if demo { return index.isMultiple(of: 2) ? 51 : Float(workspace.selected) }
    return Float(rows[index].identity.utf8.reduce(UInt32(0)) { ($0 &* 31) &+ UInt32($1) } % 997)
  }

  private let names = [
    "Luna", "Atlas", "Iris", "Nova", "Echo", "Sage", "Cleo", "Sol", "Pip", "Moss",
  ]
  private let samples = [
    "Can we make the surface respond to the rhythm of a conversation?",
    "I mapped the wave to three inputs — activity, time and the selected chat.",
    "Try a slower drift. I want it to feel calm while I’m reading.",
    "The highlights now follow the folds. The text stays still.",
    "How does it hold up when the timeline gets long?",
    "Only the rows crossing the viewport are drawn. Try scrolling back.",
    "Let’s compare frame times with the effect running and paused.",
    "I’ll keep the same conversation and replay the same scroll.",
  ]

  private func fixture(_ i: Int) -> Row {
    let n = i + Int(workspace.selected) * 2
    let author = i.isMultiple(of: 2) ? "You" : titles[Int(workspace.selected)]
    return Row(
      identity: author, author: "\(author)      ·      \(100_000-i)",
      body: samples[n % samples.count])
  }
}
