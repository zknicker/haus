import Foundation
import HausAppModel
import HausModels
import HausUI

/// Decisions as the Inbox, the chat card, and the answer reply draw them
/// (ADR 0066).
extension HausStore {
    /// The open Decisions, oldest first; nil until `decision.listOpen` lands.
    var decisionPresentations: [DecisionPresentation]? {
        decisions.open?.map(decisionPresentation)
    }

    func decisionPresentation(_ open: OpenDecision) -> DecisionPresentation {
        let decision = open.decision
        return DecisionPresentation(
            id: decision.id,
            messageID: decision.messageID,
            chatID: decision.chatID,
            asker: decisionAsker(decision, source: open.source),
            source: decisionSourceLabel(open.source),
            question: decision.question,
            evidence: decision.evidence,
            attachments: open.message.attachments.map(attachmentPresentation),
            options: decision.options,
            recommendedIndex: decision.recommendedIndex,
            due: DecisionDue(dueAt: decision.dueAt, now: .now),
            createdAt: decision.createdAt
        )
    }

    /// The viewer's first name, for the Inbox greeting.
    var viewerFirstName: String? {
        let name = membersByID[viewer.id]?.displayName ?? members?.members.first { $0.userID == viewer.id }?.handle
        return name?.split(separator: " ").first.map(String.init)
    }

    /// A Decision Message's card, read against the page it is in so an
    /// answered card can say what the answer was.
    func decisionCard(_ decision: Decision, page: ChatMessagePage?) -> DecisionCardPresentation {
        let addressee = memberName(decision.addresseeUserID)
        let asker = actorPresentation(agentID: decision.askerAgentID, userID: nil)
            ?? MessageAuthorPresentation(id: decision.askerAgentID, name: "Former Captain", avatarURL: nil, kind: .captain)
        let state: DecisionCardState = switch decision.status {
        case .open:
            .open(isAddressee: decision.addresseeUserID == viewer.id)
        case let .answered(answerMessageID, optionIndex, _):
            .answered(
                optionIndex.flatMap { decision.options.indices.contains($0) ? decision.options[$0] : nil }
                    ?? page?.messages.first { $0.id == answerMessageID }.map { RichMessageParser.oneLinePreview($0.content) }
            )
        case .withdrawn:
            .withdrawn
        case let .closed(reason, _):
            .closed(Self.closeReason(reason, addressee: addressee, asker: asker.name))
        }
        return DecisionCardPresentation(
            decisionID: decision.id,
            question: decision.question,
            evidence: decision.evidence,
            options: decision.options,
            recommendedIndex: decision.recommendedIndex,
            addresseeName: addressee,
            asker: asker,
            due: decision.isOpen ? DecisionDue(dueAt: decision.dueAt, now: .now) : nil,
            state: state
        )
    }

    /// The text an answer reply draws: "Answered: **Enroll all five**".
    static func decisionReplyContent(_ content: String) -> String {
        let answer = content.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !answer.contains("\n"), !answer.contains("*") else { return "Answered:\n\n\(answer)" }
        return "Answered: **\(answer)**"
    }

    /// An answer reply's parent line names the Decision, not the Markdown
    /// fallback its Message text holds.
    func decisionReplyParent(
        _ reference: ChatMessageReplyReference,
        page: ChatMessagePage?
    ) -> MessageReplyReferencePresentation? {
        guard let decision = page?.messages.first(where: { $0.id == reference.id })?.body?.decision,
              let author = authorPresentation(reference.author)
        else { return replyReferencePresentation(reference) }
        return MessageReplyReferencePresentation(
            id: reference.id,
            author: author,
            content: "Decision · \(decision.question)",
            createdAt: reference.createdAt,
            sequence: reference.sequence
        )
    }

    /// The Captain asks; in a Task its crew asks for it.
    private func decisionAsker(_ decision: Decision, source: DecisionSource) -> DecisionAsker {
        if case .task = source,
           let captainID = tasks.heldRecords.first(where: { $0.chatID == source.chatID })?.captainID,
           let captain = actorPresentation(agentID: captainID, userID: nil) {
            return DecisionAsker(author: captain, isCrew: true)
        }
        let author = actorPresentation(agentID: decision.askerAgentID, userID: nil)
            ?? MessageAuthorPresentation(id: decision.askerAgentID, name: "Former Captain", avatarURL: nil, kind: .captain)
        return DecisionAsker(author: author, isCrew: false)
    }

    private static func closeReason(_ reason: DecisionCloseReason, addressee: String, asker: String) -> String {
        switch reason {
        case .addresseeLeft: "\(addressee) left the Server"
        case .askerRetired: "\(asker) was retired"
        case .sourceClosed: "the conversation was archived"
        }
    }

    private func decisionSourceLabel(_ source: DecisionSource) -> String {
        switch source {
        case let .channel(_, name): name.hasPrefix("#") ? name : "#\(name)"
        case let .captain(_, name), let .task(_, name, _): name
        }
    }

    private func memberName(_ userID: String) -> String {
        let member = membersByID[userID]
        return member?.displayName?.split(separator: " ").first.map(String.init) ?? member?.handle ?? "Haus member"
    }
}
