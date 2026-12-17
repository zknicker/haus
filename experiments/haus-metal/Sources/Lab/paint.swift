import Bridge

// Wire values match ui.Paint. Only these small, value-typed commands cross the ABI.
enum Primitive: Int32 { case panel, text, aurora, avatar, meter }
enum Role: Int32 {
  case brand, directory, chat, heading, status, control, author, body, count, empty
}

extension Paint {
  var primitive: Primitive { Primitive(rawValue: kind)! }
  var meaning: Role { Role(rawValue: role)! }
}

enum Connection: String {
  case simulation = "Simulation   ·   50 agents"
  case connecting = "Connecting…"
  case reading = "Reading…"
  case live = "Local   ·   Read only"
  case offline = "Reconnecting…"
  case failed = "Read failed"
  case unavailable = "Server unavailable"
}
