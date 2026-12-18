import Foundation
import HausAppModel
import HausModels
import HausTransport

/// One fire of a Captain's reminder as `reminder.history` returns it, newest first.
/// An answer is the Captain's earliest marked message for this fire.
package struct ReminderExecution: Decodable, Equatable, Sendable {
    package struct Answer: Decodable, Equatable, Sendable {
        package let chatID: String
        package let messageID: String
        enum CodingKeys: String, CodingKey { case chatID = "chatId", messageID = "messageId" }
    }

    package struct Script: Decodable, Equatable, Sendable {
        package let exitCode: Int?
        package let outcome: String?
        package let timedOut: Bool
    }

    package let answer: Answer?
    package let fireID: String
    package let firedAt: Date
    package let reminderID: String
    package let repeatRule: String?
    package let scheduledFor: Date
    package let script: Script?
    package let title: String

    enum CodingKeys: String, CodingKey {
        case answer, firedAt, scheduledFor, script, title
        case fireID = "fireId", reminderID = "reminderId", repeatRule = "repeat"
    }

    /// `Once` for a one-shot, otherwise the cadence's frequency without a clock,
    /// because history records carry no schedule timezone.
    package var cadence: String {
        guard let repeatRule else { return "Once" }
        switch ReminderCadence(repeatRule) {
        case .interval(let label): return label
        case .unknown(let raw): return raw
        case .calendar(_, _, let weekdays):
            guard let weekdays else { return "Daily" }
            let symbols = DateFormatter().weekdaySymbols ?? []
            let names = weekdays.compactMap { symbols.indices.contains($0) ? symbols[$0] : nil }
            return "Every " + (ListFormatter.localizedString(byJoining: names))
        }
    }

    /// What the fire produced: a script's result, `No answer` when the Captain
    /// said nothing, or nil when the answer itself says so.
    package var outcome: String? {
        guard let script else { return answer == nil ? "No answer" : nil }
        switch script.outcome {
        case "failed": return "Failing"
        case "quiet": return "Quiet"
        case "recovered": return "Recovered"
        case "unchanged": return "Unchanged"
        case "woke": return (script.exitCode ?? 0) != 0 ? "Woke · failing" : "Woke"
        default: return "Not reported"
        }
    }
}

/// A Captain's scheduled reminders and the viewer zone they read in.
package struct CaptainReminders: Sendable {
    package let scheduled: [Reminder]
    package let zone: TimeZone

    package func summary(_ reminder: Reminder, now: Date = Date()) -> String {
        ReminderSchedulePresentation.rowSummary(
            fireAt: reminder.fireAt, repeatRule: reminder.repeatRule, timezone: reminder.timezone,
            context: .init(now: now, viewerZone: zone))
    }

    package func detail(_ reminder: Reminder, now: Date = Date()) -> ReminderScheduleDetail {
        ReminderSchedulePresentation.detail(
            fireAt: reminder.fireAt, repeatRule: reminder.repeatRule, timezone: reminder.timezone,
            context: .init(now: now, viewerZone: zone))
    }

    package func time(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.dateStyle = .medium
        formatter.timeStyle = .short
        formatter.timeZone = zone
        return formatter.string(from: date)
    }
}

extension Conversation {
    /// Reads the Captain's scheduled reminders with the viewer's saved zone, or the
    /// device zone while the Profile has none.
    package func captainReminders(agentID: String) async throws -> CaptainReminders {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        async let roster: MemberRoster = client.query("member.list", input: ServerScopeInput(serverID: ticket.serverID))
        let reminders: [Reminder] = try await client.query(
            "reminder.list", input: ReminderListInput(agentId: agentID, serverId: ticket.serverID, status: "scheduled"))
        let members = try await roster
        try Task.checkCancellation()
        guard scope.isCurrent(ticket) else { throw ServerScopeError.serverUnavailable }
        let saved = members.members.first { $0.userId == members.viewerUserId }?.timezone
        return CaptainReminders(
            scheduled: reminders.filter { $0.status == .scheduled && $0.ownerAgentID == agentID },
            zone: HumanTimezone.viewerZone(saved: saved))
    }

    /// Reads the Captain's execution log, newest fire first. Fetched only on request.
    package func reminderHistory(agentID: String) async throws -> [ReminderExecution] {
        guard let ticket = scope.ticket else { throw ServerScopeError.serverUnavailable }
        let entries: [ReminderExecution] = try await client.query(
            "reminder.history", input: ReminderHistoryInput(agentId: agentID, serverId: ticket.serverID))
        try Task.checkCancellation()
        guard scope.isCurrent(ticket) else { throw ServerScopeError.serverUnavailable }
        return entries
    }

    /// Where an answer lives in this window: its Channel or DM, or the Task that owns its chat.
    package func answerDestination(_ answer: ReminderExecution.Answer) -> Destination? {
        if chats.contains(where: { $0.id == answer.chatID }) { return .chat(answer.chatID) }
        return sidebar.tasks.first { $0.chatID == answer.chatID }.map { .task($0.id) }
    }
}

private struct ReminderListInput: Encodable, Sendable {
    let agentId, serverId, status: String
}

private struct ReminderHistoryInput: Encodable, Sendable {
    let agentId, serverId: String
}

private struct MemberRoster: Decodable, Sendable {
    struct Member: Decodable, Sendable {
        let userId: String?
        let timezone: String?
    }

    let members: [Member]
    let viewerUserId: String?
}
