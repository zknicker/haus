import AppKit

extension Parity {
    private struct RealtimeRequest: Decodable {
        let project, live, sent, electronSent, draft, after: String
        let missed, missedIDs: [String]
    }

    struct RealtimeReport: Encodable {
        let chatID, sentID, draft: String
        let rows: [Row]
        let missedBeforeRestart: [String]
        let observedReconnecting, composerFocused, following: Bool
        let draftSelection: Int
    }

    static func realtime(_ surface: Surface, _ data: Data, output: URL) async throws -> some Encodable {
        let request = try JSONDecoder().decode(RealtimeRequest.self, from: data)
        let client = surface.client
        let transcript = surface.transcript
        let editor = surface.editor
        let expected = [request.live, request.sent, request.electronSent] + request.missed + [request.after]
        guard let chatID = client.selected?.id, request.missed.count == request.missedIDs.count,
            Set(expected).count == expected.count
        else { throw Failure(reason: "Invalid realtime request") }

        try signal("nova-realtime-ready", in: output)
        try await wait("See a Project created in another client") {
            surface.buttons.contains { surface.sidebarRow($0)?.chat?.name == request.project }
        }
        try signal("nova-project-listed", in: output)
        try await wait("Remove a Project archived in another client") {
            !client.chats.contains { $0.name == request.project }
                && !surface.buttons.contains { surface.sidebarRow($0)?.chat?.name == request.project }
        }
        try signal("nova-project-archived", in: output)
        try await wait("Receive the peer message live") {
            visible(in: surface, matching: [request.live]).count == 1
        }
        try type(request.sent, in: surface)
        try chatKey(editor, 36)
        try await wait("Deliver the Nova message") {
            !client.draft.sending && posted(request.sent, in: transcript) != nil
        }
        guard let sentID = posted(request.sent, in: transcript) else { throw Failure(reason: "Missing sent row") }
        try type(request.draft, in: surface)
        let selection = editor.selectedRange()
        try signal("nova-realtime-live", in: output)

        try await awaitSignal("realtime-missed", in: output, seconds: 15)
        try await wait("Receive the Electron message live") {
            visible(in: surface, matching: [request.electronSent]).count == 1
        }
        let early = transcript.rows.compactMap(\.message.id).filter(request.missedIDs.contains)
        guard early.isEmpty, client.connection == .live else {
            throw Failure(reason: "Silent rows appeared before the restart")
        }
        try signal("nova-realtime-quiet", in: output)

        try await settle("Notice the Server restart", seconds: 15) { client.connection == .reconnecting }
        try composerIntact(surface, draft: request.draft, selection: selection)
        try capture(surface, to: output.appendingPathComponent("nova-reconnecting.png"))

        let recovered = Array(expected.dropLast())
        try await settle("Recover every missed message after reconnecting", seconds: 20) {
            let contents = Set(transcript.rows.map(\.message.content))
            return client.connection == .live && !client.isReading && recovered.allSatisfy(contents.contains)
        }
        guard !transcript.rows.contains(where: { $0.message.content == request.after }) else {
            throw Failure(reason: "The post-restart message arrived before reconnect recovery")
        }
        try verifyOnce(recovered, missedIDs: request.missedIDs, sentID: sentID, in: surface)
        try composerIntact(surface, draft: request.draft, selection: selection)
        try signal("nova-realtime-recovered", in: output)
        try await settle("Receive a live message after reconnecting", seconds: 12) {
            !client.isReading && transcript.rows.contains { $0.message.content == request.after }
        }
        try verifyOnce(expected, missedIDs: request.missedIDs, sentID: sentID, in: surface)
        try composerIntact(surface, draft: request.draft, selection: selection)
        try await wait("Follow the recovered messages at the end") {
            visible(in: surface, matching: expected).map(\.content) == expected && transcript.latest.isHidden
        }
        try capture(surface, to: output.appendingPathComponent("nova.png"))
        return RealtimeReport(
            chatID: chatID, sentID: sentID, draft: editor.string,
            rows: visible(in: surface, matching: expected), missedBeforeRestart: early,
            observedReconnecting: true, composerFocused: surface.window?.firstResponder === editor,
            following: transcript.latest.isHidden, draftSelection: selection.location)
    }

    private static func verifyOnce(_ expected: [String], missedIDs: [String], sentID: String, in surface: Surface) throws {
        let entries = surface.transcript.rows.map(\.message)
        let rows = entries.compactMap(\.posted)
        guard rows.count == entries.count, Set(rows.map(\.id)).count == rows.count else {
            throw Failure(reason: "The transcript shows a pending or repeated message after recovery")
        }
        let copies = expected.map { content in rows.filter { $0.content == content } }
        guard copies.allSatisfy({ $0.count == 1 }) else {
            throw Failure(reason: "Expected one copy of each message, found \(copies.map(\.count))")
        }
        let ordered = copies.compactMap(\.first)
        guard zip(ordered, ordered.dropFirst()).allSatisfy({ pair in pair.0.sequence < pair.1.sequence }),
            Array(ordered[3..<(3 + missedIDs.count)].map(\.id)) == missedIDs,
            ordered[1].id == sentID, surface.client.pendingSends.isEmpty
        else { throw Failure(reason: "Recovered rows are out of order, unposted or pending") }
    }

    private static func composerIntact(_ surface: Surface, draft: String, selection: NSRange) throws {
        let editor = surface.editor
        guard surface.window?.firstResponder === editor, editor.string == draft,
            surface.client.draft.text == draft, editor.selectedRange() == selection,
            !surface.client.draft.sending, surface.client.failedSends.isEmpty
        else { throw Failure(reason: "Reconnecting moved composer focus or changed the draft") }
    }

    private static func posted(_ content: String, in transcript: Transcript) -> String? {
        transcript.rows.first { $0.message.posted?.content == content }?.message.id
    }

    private static func signal(_ name: String, in output: URL) throws {
        try Data().write(to: output.appendingPathComponent(name))
    }

    private static func awaitSignal(_ name: String, in output: URL, seconds: Int) async throws {
        let path = output.appendingPathComponent(name).path
        try await settle("Wait for \(name)", seconds: seconds) { FileManager.default.fileExists(atPath: path) }
    }

    private static func settle(_ goal: String, seconds: Int, until done: () -> Bool) async throws {
        let deadline = ContinuousClock.now + .seconds(seconds)
        while !done() {
            guard ContinuousClock.now < deadline else { throw Failure(reason: goal) }
            try await Task.sleep(for: .milliseconds(25))
        }
    }
}
