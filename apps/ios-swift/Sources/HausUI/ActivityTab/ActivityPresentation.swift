import Foundation
import HausModels

/// What the Activity tab draws: who is working now, then the log of settled
/// turns by day. `days` is nil until the first page lands.
public struct ActivityLogPresentation: Hashable, Sendable {
    public let workingNow: [ActivityNowPresentation]
    public let days: [ActivityDayPresentation]?
    public let hasOlder: Bool
    public let isLoadingOlder: Bool
    public let failed: Bool

    public init(
        workingNow: [ActivityNowPresentation],
        days: [ActivityDayPresentation]?,
        hasOlder: Bool,
        isLoadingOlder: Bool,
        failed: Bool
    ) {
        self.workingNow = workingNow
        self.days = days
        self.hasOlder = hasOlder
        self.isLoadingOlder = isLoadingOlder
        self.failed = failed
    }
}

/// A Captain in a turn now, and the step it is on.
public struct ActivityNowPresentation: Identifiable, Hashable, Sendable {
    public let captain: CaptainIdentity
    public let step: String

    public var id: String { captain.id }

    public init(captain: CaptainIdentity, step: String) {
        self.captain = captain
        self.step = step
    }
}

/// One day of the log, newest turn first.
public struct ActivityDayPresentation: Identifiable, Hashable, Sendable {
    public let start: Date
    public let turns: [ActivityTurnPresentation]

    public var id: Date { start }

    public init(start: Date, turns: [ActivityTurnPresentation]) {
        self.start = start
        self.turns = turns
    }
}

/// One settled turn: whose, what woke it and where, how it ended, and the
/// conversation it opens.
public struct ActivityTurnPresentation: Identifiable, Hashable, Sendable {
    public let turn: AgentTurn
    public let captain: CaptainIdentity
    /// The Chat the turn's trigger names ("#product", "DM"), when known.
    public let place: String?
    public let target: HomeRowTarget

    public var id: String { turn.id }

    public init(turn: AgentTurn, captain: CaptainIdentity, place: String?, target: HomeRowTarget) {
        self.turn = turn
        self.captain = captain
        self.place = place
        self.target = target
    }

    var title: String? {
        ActivityTurnTitle.title(turn.trigger)
    }

    var outcome: String {
        TurnDetailsCopy.settled(turn)
    }
}

/// A turn's title from what woke it, as the desktop log titles a turn row
/// (`agent-turn-row-model.ts`): the request's first line, the Issue, or the
/// kind of work. Nil when the trigger is private or unrecorded.
enum ActivityTurnTitle {
    static func title(_ trigger: AgentTurnTrigger?) -> String? {
        switch trigger {
        case .message(_, _, _, let preview?), .claim(_, _, let preview?):
            let line = RichMessageParser.oneLinePreview(preview.content)
            if !line.isEmpty { return line }
            return preview.attachmentCount > 0 ? "Attachment" : nil
        case .message, .claim, .hidden, nil:
            return nil
        case .subagent:
            return "Sub-agent finished"
        case .memoryTidy(let summary):
            return summary.map { "Tidied memory · \($0)" } ?? "Tidying memory"
        case .issue(let code, _, let title, _):
            return "\(code) · \(title)"
        case .pullRequest:
            return "Pull request"
        case .greeting:
            return "Greeting"
        case .onboarding:
            return "Onboarding"
        case .reminder:
            return "Reminder"
        case .trigger:
            return "Trigger"
        }
    }

    /// The Chat a trigger names, if it names one.
    static func chatID(_ trigger: AgentTurnTrigger?) -> String? {
        switch trigger {
        case .message(_, let chatID, _, _), .claim(let chatID, _, _), .reminder(let chatID), .trigger(let chatID),
             .pullRequest(let chatID), .onboarding(let chatID), .greeting(let chatID):
            chatID
        case .subagent, .issue, .memoryTidy, .hidden, nil:
            nil
        }
    }
}

extension ActivityTurnPresentation {
    /// The Chat a turn's trigger names, for the App to route and name.
    public static func triggerChatID(_ turn: AgentTurn) -> String? {
        ActivityTurnTitle.chatID(turn.trigger)
    }
}
