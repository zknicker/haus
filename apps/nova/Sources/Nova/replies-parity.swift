import AppKit

extension Parity {
    private struct Reply: Decodable {
        let parentID, parentText, replyText: String
        let replyID, otherReplyID, otherReplyText: String?
    }

    private struct ReplyReceipt: Encodable {
        let messageID, parentID: String
        var parentInitiallyAbsent: Bool?
        var parentVisible: Bool?
    }

    static func replies(_ surface: Surface, _ input: Data, output: URL, restoring: Bool) async throws -> any Encodable {
        let request = try JSONDecoder().decode(Reply.self, from: input)
        let transcript = surface.transcript
        let client = surface.client
        if restoring {
            guard let id = request.replyID, let other = request.otherReplyID,
                let text = request.otherReplyText,
                !transcript.rows.contains(where: { $0.message.id == request.parentID })
            else { throw Failure(reason: "The parent should be outside the loaded page") }
            for (messageID, replyText) in [(other, text), (id, request.replyText)] {
                let row = try reveal(messageID, content: replyText, in: surface)
                guard row.message.posted?.reply?.parentMessageID == request.parentID,
                    row.message.posted?.reply?.parent.content == request.parentText,
                    quote(surface, row, request.parentID)?.title == request.parentText
                else { throw Failure(reason: "Missing parent excerpt on reload") }
            }
            let row = try reveal(id, content: request.replyText, in: surface)
            guard let button = quote(surface, row, request.parentID) else {
                throw Failure(reason: "Missing jump button")
            }
            try capture(surface, to: output.appendingPathComponent("nova-quote.png"))
            try hit(button, in: surface)
            try await wait("Show the original message from an older page") {
                client.isBrowsingHistory && !client.isReading &&
                visible(in: surface, matching: [request.parentText]).map(\.id) == [request.parentID]
            }
            try capture(surface, to: output.appendingPathComponent("nova.png"))
            try press("Go to latest", in: surface)
            try await wait("Return to the latest page") {
                !client.isBrowsingHistory && !client.isReading &&
                !transcript.rows.contains(where: { $0.message.id == request.parentID })
            }
            return ReplyReceipt(messageID: id, parentID: request.parentID, parentInitiallyAbsent: true, parentVisible: true)
        }

        let row = try reveal(request.parentID, content: request.parentText, in: surface)
        try expose(row, in: surface, context: false)
        try messageAction("Reply", in: surface)
        guard client.draft.replyTarget?.id == request.parentID, surface.window?.firstResponder === surface.editor else {
            throw Failure(reason: "Reply must focus the composer")
        }
        try type(request.replyText, in: surface)
        try press("#product", in: surface)
        guard client.draft.replyTarget == nil, surface.editor.string.isEmpty else {
            throw Failure(reason: "Reply leaked to another channel")
        }
        try press("#all", in: surface)
        try await wait("Return to the reply draft") {
            !client.isReading && client.draft.replyTarget?.id == request.parentID && surface.editor.string == request.replyText
        }
        try capture(surface, to: output.appendingPathComponent("nova-reply-draft.png"))
        try press("Cancel reply", in: surface)
        guard client.draft.replyTarget == nil, surface.editor.string == request.replyText else {
            throw Failure(reason: "Cancel reply lost the newer draft")
        }
        let original = try reveal(request.parentID, content: request.parentText, in: surface)
        try expose(original, in: surface, context: true)
        try messageAction("Reply", in: surface)
        try chatKey(surface.editor, 36)
        try await wait("New reply with Server-provided parent") {
            !client.draft.sending && transcript.rows.contains {
                $0.message.content == request.replyText && $0.message.posted?.reply?.parentMessageID == request.parentID
            }
        }
        guard let reply = transcript.rows.first(where: { $0.message.content == request.replyText }),
            let replyID = reply.message.id, client.draft.replyTarget == nil, client.draft.text.isEmpty,
            let excerpt = quote(surface, reply, request.parentID), excerpt.title == request.parentText,
            !excerpt.visibleRect.isEmpty, visible(in: surface, matching: [request.replyText]).count == 1
        else { throw Failure(reason: "Sent reply missing or composer still occupied") }
        try capture(surface, to: output.appendingPathComponent("nova-reply-send.png"))
        return ReplyReceipt(messageID: replyID, parentID: request.parentID)
    }

    private static func quote(_ surface: Surface, _ row: MessageRow, _ id: String) -> NSButton? {
        surface.transcript.decorations.compactMap { $0 as? NSButton }.first {
            row.message.quote?.id == id && $0.identifier?.rawValue == "quote/" + (row.message.id ?? row.message.nonce) && abs($0.frame.maxY - row.box.minY) < 1 && !$0.visibleRect.isEmpty
        }
    }
}
