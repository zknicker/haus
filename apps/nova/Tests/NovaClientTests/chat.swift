import Foundation
import HausModels
import Testing
@testable import NovaClient

@Test func failedInlineReplyKeepsItsParentFilesAndNonce() throws {
    let parent = try chatMessage("original", sequence: 1)
    let file = attachment()
    var drafts = ChatDrafts()
    drafts["all"] = Conversation.Draft(text: "Follow-up", replyTarget: parent, attachments: [file])
    drafts["product"].text = "Another chat"

    let started = drafts.begin(chatID: "all")
    let sending = try #require(started)
    #expect(drafts.sending(to: "all")?.draft.replyTarget == parent)
    #expect(drafts["all"].text.isEmpty)
    #expect(drafts["product"].text == "Another chat")
    drafts.fail(sending.nonce, chatID: "all", error: "Temporary failure")

    #expect(drafts["all"].text == "Follow-up")
    #expect(drafts["all"].replyTarget == parent)
    #expect(drafts["all"].attachments == [file])
    #expect(drafts["all"].failed)
    let restarted = drafts.begin(chatID: "all")
    let retry = try #require(restarted)
    let encoded = try JSONEncoder().encode(retry.input(serverID: "dev", chatID: "all", attachmentIDs: ["att_1"]))
    let request = try #require(JSONSerialization.jsonObject(with: encoded) as? [String: Any])
    #expect(request["replyToMessageId"] as? String == parent.id)
    #expect(request["attachmentIds"] as? [String] == ["att_1"])
    #expect(request["nonce"] as? String == sending.nonce)
}

@Test func failedAttachmentSendAndRetryLeaveNewerDraftUntouched() throws {
    let file = attachment()
    var drafts = ChatDrafts()
    drafts["all"].attachments = [file]
    let started = drafts.begin(chatID: "all")
    let sending = try #require(started)
    drafts["all"].text = "Later note"
    drafts["all"].replyTarget = try chatMessage("different-parent", sequence: 29)
    drafts.fail(sending.nonce, chatID: "all", error: "Temporary failure")

    let failed = try #require(drafts.failures(for: "all").first)
    #expect(failed.attachments == [file])
    #expect(failed.id == sending.nonce)
    let restarted = drafts.retry(failed.id, chatID: "all")
    let retry = try #require(restarted)
    #expect(retry.draft.attachments == [file])
    #expect(retry.nonce == sending.nonce)
    drafts.finish(retry.nonce, chatID: "all")

    #expect(drafts["all"].text == "Later note")
    #expect(drafts["all"].replyTarget?.id == "different-parent")
    #expect(drafts["all"].attachments.isEmpty)
    #expect(drafts.failures(for: "all").isEmpty)
}

@Test(arguments: [true, false])
func editingARestoredAttachmentCaptionReusesTheNonceOnlyForTheSameContent(equivalent: Bool) throws {
    var drafts = ChatDrafts()
    let file = attachment()
    drafts["all"] = Conversation.Draft(text: "Caption", attachments: [file])
    let firstSend = drafts.begin(chatID: "all")
    let first = try #require(firstSend)
    let restored = drafts.fail(first.nonce, chatID: "all", error: "Dropped receipt")
    #expect(restored)

    drafts["all"].editText(equivalent ? "\u{FEFF} Caption \n" : "Updated caption")
    let secondSend = drafts.begin(chatID: "all")
    let second = try #require(secondSend)
    #expect(second.draft.attachments == [file])
    #expect((second.nonce == first.nonce) == equivalent)

    let posted = try chatMessage("posted", sequence: 1, userID: "viewer", nonce: first.nonce)
    _ = drafts.reconcile([posted], in: .init(chatID: "all", serverID: "dev"), viewerID: "viewer")
    #expect(drafts.sending(to: "all")?.committed == equivalent)
    let needsRetry = drafts.fail(second.nonce, chatID: "all", error: "Dropped receipt")
    #expect(needsRetry != equivalent)
}

@MainActor @Test(arguments: [false, true], [false, true])
func droppedSendReceiptReconcilesTheAuthoritativeMessage(receiptDropsFirst: Bool, hasNewerDraft: Bool) async throws {
    let input = ChatScopeInput(chatID: "all", serverID: "dev")
    let viewerID = "viewer"
    let file = attachment()
    var drafts = ChatDrafts()
    drafts["all"] = Conversation.Draft(text: "First message", attachments: [file])
    let started = drafts.begin(chatID: "all")
    let attempt = try #require(started)
    let newerReplyTarget = try chatMessage("newer-parent", sequence: 1)
    if hasNewerDraft {
        drafts["all"].text = "Newer draft"
        drafts["all"].replyTarget = newerReplyTarget
    }

    let collisions = try [
        chatMessage("other-author", sequence: 2, nonce: attempt.nonce),
        chatMessage("other-chat", sequence: 3, chatID: "product", userID: viewerID, nonce: attempt.nonce),
        chatMessage("other-server", sequence: 4, serverID: "other", userID: viewerID, nonce: attempt.nonce),
    ]
    let committed = try chatMessage("committed", sequence: 5, userID: viewerID, nonce: attempt.nonce)
    var page = collisions
    var released: [DraftAttachment] = []
    let transcript = ChatTranscript(
        readPage: { _ in ChatMessagePage(messages: page, nextBeforeSequence: nil) },
        readEntity: { _ in throw UnexpectedRequest() })
    transcript.didReadPage = { input, messages in
        released += drafts.reconcile(messages, in: input, viewerID: viewerID)
    }
    await transcript.select(input)?.value
    #expect(drafts.sending(to: "all")?.committed == false)
    if receiptDropsFirst {
        let failed = drafts.fail(attempt.nonce, chatID: "all", error: "Dropped receipt")
        #expect(failed)
        await transcript.refresh()?.value
        #expect(released.isEmpty)
        #expect(hasNewerDraft ? drafts.failures(for: "all").count == 1 : drafts["all"].failed)
    }

    page = [committed]
    await transcript.refresh()?.value
    #expect(transcript.messages == [committed])
    if receiptDropsFirst {
        #expect(released == [file])
    } else {
        page = []
        await transcript.refresh()?.value
        let failed = drafts.fail(attempt.nonce, chatID: "all", error: "Dropped receipt")
        #expect(!failed)
        drafts.finish(attempt.nonce, chatID: "all")
    }
    #expect(drafts["all"].text == (hasNewerDraft ? "Newer draft" : ""))
    #expect(drafts["all"].replyTarget == (hasNewerDraft ? newerReplyTarget : nil))
    #expect(drafts["all"].attachments.isEmpty)
    #expect(drafts["all"].failedNonce == nil)
    #expect(!drafts["all"].failed)
    #expect(drafts.failures(for: "all").isEmpty)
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
    _ = drafts.retry(retry, chatID: "all")

    let posted = try chatMessage("posted", sequence: 1, userID: "viewer", nonce: nonce)
    _ = drafts.reconcile([posted], in: .init(chatID: "all", serverID: "dev"), viewerID: "viewer")
    #expect(drafts["all"].text.isEmpty)
    drafts.finish(nonce, chatID: "all")
    drafts["all"].text = "Third"
    let blocked = drafts.begin(chatID: "all")
    #expect(blocked == nil)
    #expect(drafts.sending(to: "all")?.nonce == retry)
    drafts.finish(retry, chatID: "all")
    #expect(drafts["all"].text == "Third")
    #expect(drafts["all"].canSend)
}

@MainActor @Test func offPageJumpStaysAtParentWhenNewMessagesArrive() async throws {
    let parent = try chatMessage("original", sequence: 1)
    let followUp = try chatMessage("follow-up", sequence: 52)
    var requests: [String?] = []
    let transcript = ChatTranscript(
        readPage: { input in
            requests.append(input.aroundMessageID)
            if input.aroundMessageID == parent.id {
                return ChatMessagePage(messages: [parent], nextBeforeSequence: nil, nextAfterSequence: 1)
            }
            return ChatMessagePage(messages: [followUp], nextBeforeSequence: 52)
        },
        readEntity: { _ in throw UnexpectedRequest() })

    await transcript.select(ChatScopeInput(chatID: "all", serverID: "dev"))?.value
    #expect(transcript.messages == [followUp])
    await transcript.jumpToMessage(parent.id)?.value
    #expect(transcript.takeJump() == parent.id)
    #expect(transcript.takeJump() == nil)
    #expect(transcript.messages == [parent])
    await transcript.refresh()?.value
    #expect(transcript.messages == [parent])
    #expect(transcript.isBrowsingHistory)
    #expect(requests == [nil, parent.id, parent.id])
}

@MainActor @Test func lateJumpCannotReplaceAnotherChatsPage() async throws {
    let parent = try chatMessage("original", sequence: 1)
    let followUp = try chatMessage("follow-up", sequence: 52)
    let product = try chatMessage("current", sequence: 1, chatID: "product")
    let entered = AsyncStream<Void>.makeStream()
    var release: CheckedContinuation<Void, Never>?
    let transcript = ChatTranscript(
        readPage: { input in
            if input.aroundMessageID == parent.id {
                await withCheckedContinuation { continuation in
                    release = continuation
                    entered.continuation.yield()
                }
                return ChatMessagePage(messages: [parent], nextBeforeSequence: nil, nextAfterSequence: 1)
            }
            return ChatMessagePage(
                messages: input.scope.chatID == "all" ? [followUp] : [product], nextBeforeSequence: nil)
        },
        readEntity: { _ in throw UnexpectedRequest() })
    await transcript.select(ChatScopeInput(chatID: "all", serverID: "dev"))?.value
    let waiting = transcript.jumpToMessage(parent.id)
    for await _ in entered.stream { break }
    await transcript.select(ChatScopeInput(chatID: "product", serverID: "dev"))?.value
    release?.resume()
    await waiting?.value
    entered.continuation.finish()
    #expect(transcript.messages == [product])
    #expect(transcript.takeJump() == nil)
    #expect(!transcript.isBrowsingHistory)
}

@MainActor @Test func reactionEventDuringPageReadRefreshesOnlyItsMessage() async throws {
    let original = try chatMessage("original", sequence: 1)
    let next = try chatMessage("next", sequence: 2)
    let actors = [
        ChatMessageReactionActor(handle: "captain", id: "viewer", kind: .agent),
        ChatMessageReactionActor(handle: "friend", id: "other", kind: .human),
        ChatMessageReactionActor(handle: "viewer", id: "viewer", kind: .human),
    ]
    var reacted = original
    reacted.reactions = [
        ChatMessageReaction(actors: actors, emoji: "👍"),
        ChatMessageReaction(actors: [actors[1]], emoji: "🎉"),
    ]
    let entered = AsyncStream<Void>.makeStream()
    let gate = AsyncStream<Void>.makeStream()
    var entityRequests: [String] = []
    var transcriptReads = 0
    let transcript = ChatTranscript(
        readPage: { _ in
            transcriptReads += 1
            entered.continuation.yield()
            for await _ in gate.stream { break }
            return ChatMessagePage(messages: [original, next], nextBeforeSequence: nil)
        },
        readEntity: { input in
            entityRequests.append(input.messageID)
            return ChatMessageEntity(message: reacted)
        })

    let reading = transcript.select(ChatScopeInput(chatID: "all", serverID: "dev"))
    for await _ in entered.stream { break }
    transcript.refreshMessage(original.id)
    transcript.refreshMessage(original.id)
    gate.continuation.yield()
    await reading?.value
    gate.continuation.finish()
    entered.continuation.finish()

    #expect(transcriptReads == 1)
    #expect(entityRequests == [original.id])
    #expect(transcript.messages == [reacted, next])
    let thumbsUp = ReactionWrite(chatID: "all", messageID: original.id, emoji: "👍")
    #expect(thumbsUp.input(for: reacted, viewerID: "viewer", serverID: "dev").remove)
    reacted.reactions = [ChatMessageReaction(actors: Array(actors.prefix(2)), emoji: "👍")]
    #expect(!thumbsUp.input(for: reacted, viewerID: "viewer", serverID: "dev").remove)
}

private struct UnexpectedRequest: Error {}

private func attachment() -> DraftAttachment {
    DraftAttachment(
        id: "selected-file", filename: "Example.png", mediaType: "image/png",
        localURL: URL(filePath: "/tmp/Example.png"), sizeBytes: 12)
}

private func chatMessage(
    _ id: String, sequence: Int, chatID: String = "all", serverID: String = "dev",
    userID: String = "author", nonce: String? = nil
) throws -> ChatMessage {
    let wire = """
        {"attachments":[],"author":{"kind":"human","userId":"\(userID)"},
        "chatId":"\(chatID)","content":"Original text","createdAt":0,
        "id":"\(id)","nonce":"\(nonce ?? "nonce-\(id)")","sequence":\(sequence),"serverId":"\(serverID)"}
        """
    return try JSONDecoder().decode(ChatMessage.self, from: Data(wire.utf8))
}
