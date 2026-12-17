import Foundation
import HausModels
import Testing
@testable import NovaClient

enum SendOrder: CaseIterable { case receiptFirst, pageFirst, failed, failedBesideNewDraft }

@MainActor @Test(arguments: SendOrder.allCases)
func receiptKeepsItsRowUntilTheVisibleWindowCatchesUp(order: SendOrder) async throws {
    let scope = ChatScopeInput(chatID: "all", serverID: "dev")
    var page = [try chatMessage("earlier", sequence: 20)]
    var drafts = ChatDrafts()
    let transcript = ChatTranscript(
        readPage: { _ in .init(messages: page, nextBeforeSequence: 20) },
        readEntity: { _ in throw CancellationError() })
    var released = [DraftAttachment]()
    transcript.didReadPage = { input, messages, displayedThrough in
        released += drafts.reconcile(messages, in: input, viewerID: "viewer", displayedThrough: displayedThrough)
    }
    await transcript.select(scope)?.value
    let file = exampleChatAttachment()
    drafts["all"] = Conversation.Draft(text: "Photo", attachments: [file])
    let attempt = drafts.begin(chatID: "all")
    let nonce = try #require(attempt).nonce
    switch order {
    case .receiptFirst: released += drafts.finish(nonce, chatID: "all", sequence: 21)
    case .failed, .failedBesideNewDraft:
        if order == .failedBesideNewDraft { drafts["all"].text = "Next" }
        drafts.fail(nonce, chatID: "all", error: "Dropped receipt")
    case .pageFirst: break
    }
    transcript.followingLatest = false
    page.append(try chatMessage("posted", sequence: 21, userID: "viewer", nonce: nonce))
    await transcript.refresh()?.value
    #expect(transcript.messages?.last?.sequence == 20)
    if order == .pageFirst {
        let retry = drafts.fail(nonce, chatID: "all", error: "Dropped receipt")
        #expect(!retry)
        released += drafts.finish(nonce, chatID: "all", sequence: nil)
    }
    #expect(drafts.pending(in: "all").map(\.nonce) == [nonce])
    #expect(drafts.sending(to: "all") == nil)
    #expect(drafts["all"].text == (order == .failedBesideNewDraft ? "Next" : ""))
    #expect(drafts.failures(for: "all").isEmpty)
    #expect(released.isEmpty)

    transcript.showLatest()
    await transcript.refresh()?.value
    #expect(transcript.messages?.last?.sequence == 21)
    #expect(drafts.pending(in: "all").isEmpty)
    #expect(released == [file])
}

@Test func retryKeepsTheSelectedMentionAndAttachmentBesideANewerDraft() throws {
    let file = exampleChatAttachment()
    let original = "For [@Sam](user://usr_one)"
    let newer = "Later note for [@Sam](user://usr_two)"
    var drafts = ChatDrafts()
    drafts["all"] = Conversation.Draft(text: original, attachments: [file])
    let started = drafts.begin(chatID: "all")
    let sending = try #require(started)
    drafts["all"].text = newer
    drafts["all"].replyTarget = try chatMessage("different-parent", sequence: 29)
    drafts.fail(sending.nonce, chatID: "all", error: "Temporary failure")

    let failed = try #require(drafts.failures(for: "all").first)
    #expect(failed.attachments == [file])
    #expect(failed.id == sending.nonce)
    #expect(drafts["all"].text == newer)
    let restored = drafts.restore(failed.id, chatID: "all")
    #expect(restored)
    #expect(drafts["all"].text == original)
    let parked = try #require(drafts.failures(for: "all").first)
    #expect(parked.text == newer)
    #expect(parked.error == nil)
    let restarted = drafts.begin(chatID: "all")
    let retry = try #require(restarted)
    #expect(retry.draft.attachments == [file])
    #expect(retry.nonce == sending.nonce)
    let encoded = try JSONEncoder().encode(retry.input(serverID: "dev", chatID: "all", attachmentIDs: ["att_1"]))
    let request = try #require(JSONSerialization.jsonObject(with: encoded) as? [String: Any])
    #expect(request["content"] as? String == original)
    #expect(request["attachmentIds"] as? [String] == ["att_1"])
    let blocked = drafts.restore(parked.id, chatID: "all")
    #expect(!blocked)
    let released = drafts.finish(retry.nonce, chatID: "all", sequence: 30)
    #expect(released.isEmpty)
    #expect(drafts.pending(in: "product").isEmpty)
    #expect(drafts.pending(in: "all").map(\.nonce) == [retry.nonce])
    #expect(drafts.retainedAttachments == [file])

    let recovered = drafts.restore(parked.id, chatID: "all")
    #expect(recovered)
    #expect(drafts["all"].text == newer)
    #expect(drafts["all"].replyTarget?.id == "different-parent")
    #expect(drafts["all"].attachments.isEmpty)
    #expect(drafts["all"].sendError == nil)
    #expect(drafts.failures(for: "all").isEmpty)
    let posted = try chatMessage("posted", sequence: 30, userID: "viewer", nonce: retry.nonce)
    let cleaned = drafts.reconcile([posted], in: .init(chatID: "all", serverID: "dev"), viewerID: "viewer", displayedThrough: 30)
    #expect(cleaned == [file])
    #expect(drafts.pending(in: "all").isEmpty)
    #expect(drafts.retainedAttachments.isEmpty)
    #expect(drafts["all"].text == newer)
}

@Test func lateConfirmationCannotReplaceAnActiveRetry() throws {
    var drafts = ChatDrafts()
    drafts["all"].text = "First"
    let first = drafts.begin(chatID: "all")
    let retry = try #require(first).nonce
    drafts["all"].text = "Second"
    drafts.fail(retry, chatID: "all", error: "Offline")
    let second = drafts.begin(chatID: "all")
    let nonce = try #require(second).nonce
    drafts.fail(nonce, chatID: "all", error: "Missing receipt")
    let restored = drafts.restore(retry, chatID: "all")
    #expect(restored)
    #expect(drafts.failures(for: "all").first?.id == nonce)
    let resend = drafts.begin(chatID: "all")
    #expect(resend?.nonce == retry)

    let posted = try chatMessage("posted", sequence: 1, userID: "viewer", nonce: nonce)
    _ = drafts.reconcile([posted], in: .init(chatID: "all", serverID: "dev"), viewerID: "viewer", displayedThrough: 1)
    #expect(drafts.failures(for: "all").isEmpty)
    #expect(drafts["all"].text.isEmpty)
    _ = drafts.finish(nonce, chatID: "all", sequence: 1)
    drafts["all"].text = "Third"
    let blocked = drafts.begin(chatID: "all")
    #expect(blocked == nil)
    #expect(drafts.sending(to: "all")?.nonce == retry)
    _ = drafts.finish(retry, chatID: "all", sequence: 2)
    #expect(drafts["all"].text == "Third")
    #expect(drafts["all"].canSend)
}
