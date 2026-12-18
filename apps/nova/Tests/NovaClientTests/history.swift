import Foundation
import HausModels
import Testing
@testable import NovaClient

@MainActor @Test func olderHistorySurvivesLiveRefreshAndConversationSwitch() async throws {
    let original = try historyMessages(51...100)
    let older = try historyMessages(1...50)
    let later = try historyMessages(52...101)
    let other = try historyMessages(1...1, chat: "product")
    var latest = original
    var beforeReads: [Int] = []
    let transcript = ChatTranscript(
        readPage: { input in
            if input.scope.chatID == "product" { return .init(messages: other, nextBeforeSequence: nil) }
            if case .before(let sequence) = input.selector {
                beforeReads.append(sequence)
                return .init(messages: older, nextBeforeSequence: nil, nextAfterSequence: 50)
            }
            return .init(messages: latest, nextBeforeSequence: latest.first?.sequence)
        },
        readEntity: { _ in throw Unavailable() })
    let all = ChatScopeInput(chatID: "all", serverID: "dev")
    await transcript.select(all)?.value
    #expect(transcript.messages == original)

    let page = transcript.loadMore(.older)
    transcript.loadMore(.older)
    await page?.value
    #expect(beforeReads == [51])
    #expect(transcript.messages == older + original)
    #expect(!transcript.isBrowsingHistory)

    latest = later
    await transcript.refresh()?.value
    #expect(transcript.messages == older + original + later.suffix(1))
    #expect(transcript.loadMore(.older) == nil)
    await transcript.select(.init(chatID: "product", serverID: "dev"))?.value
    #expect(transcript.messages == other)
    await transcript.select(all)?.value
    let reading = older + original + later.suffix(1)
    #expect(transcript.messages == reading)

    // Reconnect after a full page of discussion while reading the previous page.
    latest = try historyMessages(201...250)
    transcript.followingLatest = false
    await transcript.refresh()?.value
    #expect(transcript.messages == reading)
    #expect(transcript.isBrowsingHistory)
    transcript.showLatest()
    await transcript.refresh()?.value
    #expect(transcript.messages == latest)
    #expect(!transcript.isBrowsingHistory)
}

@MainActor @Test func canceledOlderReadCannotWriteIntoAnotherChat() async throws {
    let original = try historyMessages(51...100)
    let older = try historyMessages(1...50)
    let other = try historyMessages(1...1, chat: "product")
    let entered = AsyncStream<Void>.makeStream()
    var release: CheckedContinuation<Void, Never>?
    let transcript = ChatTranscript(
        readPage: { input in
            if input.scope.chatID == "product" { return .init(messages: other, nextBeforeSequence: nil) }
            if case .before = input.selector {
                await withCheckedContinuation {
                    release = $0
                    entered.continuation.yield()
                }
                return .init(messages: older, nextBeforeSequence: nil)
            }
            return .init(messages: original, nextBeforeSequence: 51)
        },
        readEntity: { _ in throw Unavailable() })
    let all = ChatScopeInput(chatID: "all", serverID: "dev")
    await transcript.select(all)?.value
    let waiting = transcript.loadMore(.older)
    for await _ in entered.stream { break }
    await transcript.select(.init(chatID: "product", serverID: "dev"))?.value
    release?.resume()
    await waiting?.value
    entered.continuation.finish()
    #expect(transcript.messages == other)
    await transcript.select(all)?.value
    #expect(transcript.messages == original)
}

private struct Unavailable: Error {}

private func historyMessages(_ range: ClosedRange<Int>, chat: String = "all") throws -> [ChatMessage] {
    try range.map { sequence in
        let wire = """
            {"attachments":[],"author":{"kind":"human","userId":"author"},"chatId":"\(chat)",
            "content":"History","createdAt":0,"id":"\(chat)-\(sequence)","nonce":"nonce-\(sequence)",
            "sequence":\(sequence),"serverId":"dev"}
            """
        return try JSONDecoder().decode(ChatMessage.self, from: Data(wire.utf8))
    }
}
