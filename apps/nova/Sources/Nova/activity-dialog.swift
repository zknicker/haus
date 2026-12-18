import AppKit
import HausModels
import NovaClient

/// One settled turn's summary, opened from its Activity row.
@MainActor final class ActivityDialog: SurfaceDialog {
    struct Fact: Encodable, Equatable {
        let name: String
        let value: String
    }

    let runID: String
    let facts: [Fact]
    private let grid = NSGridView()
    private(set) var done: NSButton!
    override var keyLoop: [NSView] { [done] }

    init(_ turn: AgentTurn, activity: Activity) {
        runID = turn.runID
        facts = Self.facts(turn, activity)
        super.init(title: Activity.headline(turn))
        heading.lineBreakMode = .byTruncatingTail
        heading.toolTip = heading.stringValue
        identifier = .init("activity.detail")
        setAccessibilityIdentifier("activity.detail")
        for fact in facts {
            let name = NSTextField(labelWithString: fact.name)
            name.textColor = .secondaryLabelColor
            name.alignment = .right
            name.setAccessibilityElement(false)
            let value = NSTextField(labelWithString: fact.value)
            value.lineBreakMode = .byTruncatingTail
            value.isSelectable = true
            value.toolTip = fact.value
            value.setAccessibilityLabel(fact.name)
            value.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)
            grid.addRow(with: [name, value])
        }
        grid.rowSpacing = 8
        grid.columnSpacing = 12
        grid.column(at: 0).xPlacement = .trailing
        cardSize = CGSize(width: 460, height: CGFloat(124 + facts.count * 25))
        grid.column(at: 0).width = 96
        grid.column(at: 1).width = cardSize.width - 40 - 96 - grid.columnSpacing
        card.addSubview(grid)
        done = button("Done", #selector(close), key: "\r")
    }

    required init?(coder: NSCoder) { fatalError("No storyboard") }

    func open(in surface: Surface) { present(in: surface, focus: done) }

    override func dismiss() {
        let surface = host
        super.dismiss()
        surface?.refresh()
    }

    override func layout() {
        super.layout()
        let rows = CGFloat(facts.count * 25)
        grid.frame = CGRect(x: 20, y: cardSize.height - 56 - rows, width: cardSize.width - 40, height: rows)
        done.frame = CGRect(x: cardSize.width - 108, y: 16, width: 88, height: 30)
    }

    @objc private func close() { dismiss() }

    private static func facts(_ turn: AgentTurn, _ activity: Activity) -> [Fact] {
        let elapsed = Duration.seconds(max(0, turn.endedAt.timeIntervalSince(turn.startedAt)))
        var status = turn.status.rawValue.capitalized
        if let failure = turn.failureKind { status += "  ·  " + failure.replacingOccurrences(of: "_", with: " ") }
        return [
            Fact(name: "Captain", value: activity.captainName(turn.agentID)),
            Fact(name: "Status", value: status),
            Fact(name: "Started", value: turn.startedAt.formatted(date: .abbreviated, time: .standard)),
            Fact(name: "Duration", value: elapsed.formatted(.units(allowed: [.hours, .minutes, .seconds], width: .abbreviated))),
            Fact(name: "Request", value: request(turn.trigger)),
            Fact(name: "Messages", value: turn.messageCount == 1 ? "1 sent" : "\(turn.messageCount) sent"),
            Fact(name: "Work", value: work(turn.activity)),
        ]
    }

    private static func request(_ trigger: AgentTurnTrigger?) -> String {
        switch trigger {
        case .message(let author, _, _, let preview):
            preview?.content ?? (author == .human ? "A message" : "A Captain’s message")
        case .claim(_, _, let preview): preview?.content ?? "A claimed message"
        case .reminder: "A reminder"
        case .trigger: "An automation"
        case .pullRequest: "A pull request"
        case .onboarding: "Onboarding"
        case .greeting: "A greeting in #all"
        case .subagent: "A sub-agent"
        case .issue(let code, _, let title, let more):
            code + " " + title + (more.map { " and \($0) more" } ?? "")
        case .memoryTidy: "Tidying memory"
        case .hidden: "A private chat"
        case nil: "Not recorded"
        }
    }

    private static func work(_ summary: AgentTurnActivitySummary) -> String {
        let parts = summary.operations.compactMap { operation -> String? in
            let count = operation.completed + operation.failed + operation.interrupted
            guard count > 0 else { return nil }
            return "\(count) " + noun(operation.category, plural: count != 1)
        }
        return parts.isEmpty ? "No tool use" : parts.joined(separator: ", ")
    }

    private static func noun(_ category: AgentTurnOperationCategory, plural: Bool) -> String {
        let (one, many): (String, String) = switch category {
        case .browsing: ("page", "pages")
        case .checkingMessages: ("message check", "message checks")
        case .delegating: ("delegation", "delegations")
        case .editingFiles: ("file edit", "file edits")
        case .generatingImage: ("image", "images")
        case .generatingVideo: ("video", "videos")
        case .readingFiles: ("file read", "file reads")
        case .runningCommand: ("command", "commands")
        case .searchingWeb: ("web search", "web searches")
        case .updatingInstructions: ("instruction update", "instruction updates")
        case .usingTool: ("tool call", "tool calls")
        }
        return plural ? many : one
    }
}
