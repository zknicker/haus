import Foundation
import HausModels
import Testing
@testable import HausUI

/// A turn row's title follows the desktop log's (`agent-turn-row-model.ts`).
struct ActivityPresentationTests {
    @Test func aRequestTitlesItsTurnByItsPlainTextOrItsAttachment() throws {
        let text = try preview(#"{"attachmentCount":0,"content":"Ship the **build**"}"#)
        let photo = try preview(#"{"attachmentCount":1,"content":""}"#)

        #expect(ActivityTurnTitle.title(.message(author: .human, chatID: "c", messageID: "m", preview: text)) == "Ship the build")
        #expect(ActivityTurnTitle.title(.claim(chatID: "c", messageID: "m", preview: photo)) == "Attachment")
        #expect(ActivityTurnTitle.title(.message(author: .human, chatID: "c", messageID: "m", preview: nil)) == nil)
    }

    private func preview(_ json: String) throws -> AgentTurnTriggerPreview {
        try HausJSON.decoder().decode(AgentTurnTriggerPreview.self, from: Data(json.utf8))
    }

    @Test func workTitlesNameTheKindAndPrivateTurnsHaveNone() {
        #expect(ActivityTurnTitle.title(.issue(code: "GEN-12", issueID: "i", title: "Fix login", more: nil)) == "GEN-12 · Fix login")
        #expect(ActivityTurnTitle.title(.reminder(chatID: "c")) == "Reminder")
        #expect(ActivityTurnTitle.title(.memoryTidy(summary: "Merged notes")) == "Tidied memory · Merged notes")
        #expect(ActivityTurnTitle.title(.subagent) == "Sub-agent finished")
        #expect(ActivityTurnTitle.title(.hidden) == nil)
        #expect(ActivityTurnTitle.title(nil) == nil)
    }

    @Test func onlyATriggerInAChatNamesOne() {
        #expect(ActivityTurnTitle.chatID(.pullRequest(chatID: "chat_a")) == "chat_a")
        #expect(ActivityTurnTitle.chatID(.subagent) == nil)
        #expect(ActivityTurnTitle.chatID(.issue(code: "GEN-1", issueID: "i", title: "t", more: 2)) == nil)
    }
}
