import Foundation
import HausModels

/// One row of a turn's trace: a reasoning block or a tool call with its evidence.
package struct TurnStep: Equatable, Sendable {
    package enum Kind: Equatable, Sendable {
        case reasoning
        case tool(AgentExecutionStatus)
    }

    package let key: String
    package let kind: Kind
    package let title: String
    package let detail: String
    package let startedAt: Date
}

extension AgentExecutionJournal {
    /// Reasoning and tool calls in the order they started.
    var steps: [TurnStep] {
        let thoughts = (reasoning ?? []).map { block in
            TurnStep(key: "reasoning:" + block.id, kind: .reasoning, title: "Thinking",
                detail: block.text.trimmingCharacters(in: .whitespacesAndNewlines)
                    + (block.truncated == true ? "\n…" : ""),
                startedAt: block.startedAt)
        }
        let calls = tools.map { tool in
            TurnStep(key: "tool:" + tool.toolCallID, kind: .tool(tool.status), title: tool.title,
                detail: tool.evidence, startedAt: tool.startedAt)
        }
        return (thoughts + calls).sorted {
            $0.startedAt == $1.startedAt ? $0.key < $1.key : $0.startedAt < $1.startedAt
        }
    }
}

extension ExecutionJournalTool {
    var title: String {
        let name = nativeName ?? toolName
        guard let summary = input?.summary, !summary.isEmpty else { return name }
        return name + "  " + summary
    }

    var evidence: String {
        var sections: [String] = []
        if let input { sections.append("Input\n" + input.text) }
        if let output = output ?? finalResult?.output ?? preliminary?.output {
            sections.append("Output\n" + output.text)
        }
        if let failure {
            sections.append("Failed\n" + failure.message + (failure.exitCode.map { " (exit \($0))" } ?? ""))
        } else if let error = error ?? finalResult?.error {
            sections.append("Error\n" + error.text)
        }
        if sections.isEmpty { return status == .running ? "Waiting for output." : "No output." }
        return sections.joined(separator: "\n\n")
    }
}

private extension JSONValue {
    /// A one-line label: the command or path a tool acted on when it names one.
    var summary: String? {
        if case .object(let fields) = self {
            for key in ["command", "path", "file_path", "url", "query", "pattern"] {
                if case .string(let value)? = fields[key] { return Self.oneLine(value) }
            }
            return nil
        }
        if case .string(let value) = self { return Self.oneLine(value) }
        return nil
    }

    var text: String {
        switch self {
        case .string(let value): return value
        case .object(let fields):
            if fields.count == 1, case .string(let value)? = fields["command"] { return value }
            return encoded
        default: return encoded
        }
    }

    private var encoded: String {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
        return (try? encoder.encode(self)).flatMap { String(data: $0, encoding: .utf8) } ?? ""
    }

    private static func oneLine(_ value: String) -> String {
        let lines = value.split(whereSeparator: \.isNewline).map { $0.trimmingCharacters(in: .whitespaces) }
        let line = lines.filter { !$0.isEmpty }.joined(separator: "; ")
        return line.count > 96 ? String(line.prefix(95)) + "…" : line
    }
}
