import CryptoKit
import Foundation
import HausModels
import HausTransport

extension Conversation {
    package func avatar(_ path: String) async throws -> Data {
        guard path.hasPrefix("/api/avatars/"), let url = URL(string: path, relativeTo: serverOrigin),
            url.host == serverOrigin.host, url.port == serverOrigin.port, url.path.hasPrefix("/api/avatars/")
        else { throw URLError(.badURL) }
        let (data, response) = try await URLSession.shared.data(from: url.absoluteURL)
        guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.badServerResponse) }
        return data
    }

    // A viewer can outlive its transcript page. Keep the originating message as
    // the attachment's scope while new messages push older rows off the page.
    package func file(_ attachment: AttachmentMetadata, in message: ChatMessage) async throws -> URL {
        guard let viewerID, let ticket = scope.ticket, message.serverID == ticket.serverID,
            message.chatID == chatID, message.attachments.contains(attachment)
        else { throw CancellationError() }
        if mediaCache == nil {
            let key = SHA256.hash(data: Data("\(serverOrigin)/\(viewerID)".utf8))
                .map { String(format: "%02x", $0) }.joined()
            mediaCache = AttachmentFileCache(root: AttachmentFileCache.defaultRoot.appending(path: "Nova/\(key)"))
        }
        let url = try await mediaCache!.file(
            serverID: ticket.serverID, attachmentID: attachment.id, displayFilename: attachment.filename
        ) { [client] in
            try await client.downloadAttachment(
                serverID: ticket.serverID, attachmentID: attachment.id, displayFilename: attachment.filename)
        }
        guard scope.isCurrent(ticket), message.chatID == chatID else { throw CancellationError() }
        return url
    }
}
