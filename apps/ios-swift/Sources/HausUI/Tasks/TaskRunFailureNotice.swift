import Foundation
import HausModels

/// What a run's own error says: its first sentence, and the whole text when
/// that says more. Ported from desktop's `readFailureCause`.
struct TaskRunFailureCause: Equatable {
    let reason: String
    let detail: String?

    init?(message: String?) {
        guard let text = Self.nonBlank(message) else { return nil }
        reason = Self.withoutStop(Self.firstSentence(Self.payloadMessage(text) ?? text))
        detail = Self.withoutStop(text) == reason ? nil : text
    }

    init?(journal: AgentExecutionJournal?) {
        let message: String? = switch journal?.error {
        case .string(let text): text
        case .object(let fields): fields["message"].flatMap(Self.text)
        default: nil
        }
        self.init(message: journal?.failure?.message ?? message)
    }

    private static func firstSentence(_ text: String) -> String {
        guard let gap = text.firstRange(of: /[.!?]\s/) else { return text }
        return String(text[...gap.lowerBound])
    }

    private static func payloadMessage(_ text: String) -> String? {
        guard let open = text.firstIndex(of: "{"), let close = text.lastIndex(of: "}"), open < close,
              case .object(let payload)? = try? JSONDecoder().decode(JSONValue.self, from: Data(text[open...close].utf8))
        else { return nil }
        if case .object(let error)? = payload["error"], let message = error["message"].flatMap(self.text) {
            return message
        }
        return payload["message"].flatMap(self.text)
    }

    private static func text(_ value: JSONValue) -> String? {
        guard case .string(let text) = value else { return nil }
        return nonBlank(text)
    }

    private static func nonBlank(_ text: String?) -> String? {
        let trimmed = text?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return trimmed.isEmpty ? nil : trimmed
    }

    private static func withoutStop(_ sentence: String) -> String {
        guard let last = sentence.last, ".!?".contains(last) else { return sentence }
        return String(sentence.dropLast())
    }
}

/// What a Task chat says under a run that failed, ported from desktop's
/// `run-failure-notice.ts`.
struct TaskRunFailureNotice: Equatable {
    enum Kind: Equatable {
        case checkout
        case connection
        case failed
    }

    let kind: Kind
    let title: String
    var description: String?
    /// The whole error, folded under the notice.
    var detail: String?
    /// The step the run stopped at, which Show opens.
    var failedStepID: String?

    init(
        failureKind: String?,
        cause: TaskRunFailureCause?,
        failedStep: TurnStep?,
        machine: String?,
        modelID: String?
    ) {
        if failureKind == "authentication", let modelID {
            title = "Agent could not reply"
            if let provider = ModelProvider.forModel(modelID) {
                kind = .connection
                description = "\(provider.displayName) is disconnected\(machine.map { " on \($0)" } ?? "")."
            } else {
                kind = .failed
                description = "Haus does not offer \(modelID)."
            }
            return
        }
        let reason = cause?.reason ?? failureKind.flatMap(TaskRunFailure.reason)
        if failureKind == "checkout" {
            let title = reason ?? "Repo could not be opened"
            let rest = cause?.detail?.dropFirst(title.count + 1).trimmingCharacters(in: .whitespacesAndNewlines)
            kind = .checkout
            self.title = title
            description = rest.flatMap { $0.isEmpty ? nil : $0 }
            return
        }
        kind = .failed
        title = reason ?? "The run failed"
        description = failedStep.map { "Stopped at \($0.label)." }
        detail = cause?.detail
        failedStepID = failedStep?.id
    }
}

/// What a failed run needs from the App: the Task's model and Machine for its
/// words, and what its buttons do.
public struct TaskRunRecovery {
    let modelID: String?
    let machine: String?
    let connect: () -> Void
    let retryCheckout: (_ withoutRepo: Bool) async throws -> Void

    public init(
        modelID: String?,
        machine: String?,
        connect: @escaping () -> Void,
        retryCheckout: @escaping (_ withoutRepo: Bool) async throws -> Void
    ) {
        self.modelID = modelID
        self.machine = machine
        self.connect = connect
        self.retryCheckout = retryCheckout
    }
}
