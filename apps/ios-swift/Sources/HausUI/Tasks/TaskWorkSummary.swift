import Foundation
import HausModels

/// What one work stretch did, desktop's `work-summary.ts`: its counts by kind,
/// how long it thought, and how it ended. Its line reads
/// "Worked for 1m 4s · thought for 6s, read 3 files, ran 2 commands", or live
/// "Reading Package.swift… · read 2 files".
struct TaskWorkSummary: Equatable {
    enum CountKey: CaseIterable {
        case read, search, edit, command, web, subagent, tool
    }

    struct Line: Equatable {
        let lead: String
        let duration: String?
        let counts: String?

        var text: String {
            let head = duration.map { "\(lead) \($0)" } ?? lead
            return counts.map { "\(head) · \($0)" } ?? head
        }
    }

    let phase: TaskRun.Phase
    var counts: [CountKey: Int] = [:]
    var durationLabel: String?
    var liveLabel: String?
    var thinkingMs = 0
    var workCount = 0

    /// A settled stretch, from its run's outline.
    init(outline: AgentExecutionOutline, window: TaskWorkWindow, phase: TaskRun.Phase) {
        let slice = window.slice(outline)
        let top = slice.steps.filter { $0.depth == 0 && $0.kind != .bookkeeping }
        self.phase = phase
        durationLabel = TraceDuration.step(milliseconds: slice.durationMs)
        workCount = top.count
        for step in top {
            if step.kind == .reasoning { thinkingMs += step.durationMs ?? 0 }
            let key = step.kind == .subagent ? .subagent : step.toolKind.flatMap(Self.countKey)
            if let key { counts[key, default: 0] += 1 }
        }
    }

    /// A stretch read from its journal: the live one, or a settled one opened.
    init(journal: AgentExecutionJournal, window: TaskWorkWindow, phase: TaskRun.Phase, now: Date) {
        let slice = window.slice(tools: journal.tools, reasoning: journal.reasoning ?? [])
        self.phase = phase
        workCount = slice.tools.count + slice.reasoning.count
        for tool in slice.tools where tool.status != .running {
            let key = tool.subagent == nil ? Self.countKey(TraceToolLabel.kind(tool.toolName)) : .subagent
            if let key { counts[key, default: 0] += 1 }
        }
        for thought in slice.reasoning {
            guard let end = thought.endedAt else { continue }
            thinkingMs += Int((end.timeIntervalSince(thought.startedAt) * 1_000).rounded())
        }
        let start = max(journal.startedAt, window.from ?? journal.startedAt)
        let end = window.to ?? journal.endedAt ?? now
        durationLabel = TraceDuration.step(milliseconds: Int((max(0, end.timeIntervalSince(start)) * 1_000).rounded()))
        liveLabel = Self.liveLabel(tools: slice.tools, reasoning: slice.reasoning)
    }

    /// A live run before its journal arrives: only that it is working.
    init(phase: TaskRun.Phase) {
        self.phase = phase
    }

    /// A settled run with neither outline nor journal: its turn's span.
    init(run: TaskRun) {
        phase = run.phase
        if let start = run.startedAt, let end = run.endedAt {
            durationLabel = TraceDuration.elapsed(from: start, to: end)
        }
    }

    var isQuiet: Bool {
        workCount == 0 && (phase == .completed || isFailure)
    }

    var isFailure: Bool {
        if case .failed = phase { return true }
        return false
    }

    var line: Line {
        let counts = countsLabel
        if phase == .running {
            return Line(lead: liveLabel.map { "\($0)…" } ?? "Working", duration: nil, counts: counts)
        }
        let (timed, untimed) = switch phase {
        case .failed: ("Failed after", "Failed")
        case .interrupted: ("Stopped after", "Stopped")
        default: ("Worked for", "Worked")
        }
        return Line(lead: durationLabel == nil ? untimed : timed, duration: durationLabel, counts: counts)
    }

    var countsLabel: String? {
        let seconds = Int((Double(thinkingMs) / 1_000).rounded())
        let thought: String? = seconds < 1 ? nil : seconds < 60 ? "\(seconds)s" : "\(Int((Double(seconds) / 60).rounded()))m"
        let parts = CountKey.allCases.compactMap { key in
            counts[key].flatMap { $0 > 0 ? Self.phrase(key, $0) : nil }
        }
        let label = ((thought.map { ["thought for \($0)"] } ?? []) + parts).joined(separator: ", ")
        return label.isEmpty ? nil : label
    }

    static func countKey(_ kind: ExecutionToolKind) -> CountKey? {
        switch kind {
        case .compaction, .message: nil
        case .fileChange, .fileEdit, .fileWrite: .edit
        case .fileRead: .read
        case .generic, .image, .mcp: .tool
        case .search: .search
        case .shell: .command
        case .subagent: .subagent
        case .web: .web
        }
    }

    private static func phrase(_ key: CountKey, _ count: Int) -> String {
        switch key {
        case .command: "ran \(plural(count, "command"))"
        case .edit: "edited \(plural(count, "file"))"
        case .read: "read \(plural(count, "file"))"
        case .search: "searched \(plural(count, "time"))"
        case .subagent: "ran \(plural(count, "sub-agent"))"
        case .tool: "used \(plural(count, "tool"))"
        case .web: "browsed \(plural(count, "page"))"
        }
    }

    private static func plural(_ count: Int, _ noun: String) -> String {
        "\(count) \(noun)\(count == 1 ? "" : "s")"
    }

    /// The newest running call's present tense, or Thinking while a thought streams.
    private static func liveLabel(tools: [ExecutionJournalTool], reasoning: [ExecutionJournalReasoning]) -> String? {
        let tool = tools.last { $0.status == .running }
        let thought = reasoning.last { $0.endedAt == nil }
        if let thought, tool.map({ thought.startedAt > $0.startedAt }) ?? true { return "Thinking" }
        guard let tool else { return nil }
        let label = tool.subagent.map { TraceLabel.verb("Ran", "Running", $0.label) }
            ?? TraceToolLabel.label(toolName: tool.toolName, input: tool.input)
        return label.present
    }
}
