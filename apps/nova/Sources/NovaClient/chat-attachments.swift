import Foundation
import HausTransport
import UniformTypeIdentifiers

package struct DraftAttachment: Identifiable, Sendable, Equatable {
    package let id: String
    package let filename: String
    package let mediaType: String
    package let localURL: URL
    package let sizeBytes: Int
    package var isImage: Bool { mediaType.hasPrefix("image/") }
}

extension Conversation {
    package func addAttachments(_ urls: [URL]) {
        add(urls.map(DraftAttachment.Source.file))
    }

    package func addImage(_ png: Data) {
        add([.png(png)])
    }

    package func removeAttachment(_ id: String) {
        guard let chatID, let index = draft.attachments.firstIndex(where: { $0.id == id }) else { return }
        let removed = drafts[chatID].attachments.remove(at: index)
        drafts[chatID].attachmentError = nil
        drafts[chatID].revise()
        attachmentStaging.trash([removed])
        changed()
    }

    private func add(_ sources: [DraftAttachment.Source]) {
        guard !sources.isEmpty, let chatID, let ticket = scope.ticket, selected?.isReadOnly != true else {
            return
        }
        drafts[chatID].imports += 1
        drafts[chatID].attachmentError = nil
        let previous = attachmentImport
        attachmentImport = Task {
            await previous?.value
            guard scope.isCurrent(ticket) else { return }
            let capacity = max(0, 20 - drafts[chatID].attachments.count)
            let result = await attachmentStaging.prepare(Array(sources.prefix(capacity)))
            guard scope.isCurrent(ticket) else {
                attachmentStaging.trash(result.attachments)
                return
            }
            drafts[chatID].imports -= 1
            drafts[chatID].attachments.append(contentsOf: result.attachments)
            if !result.attachments.isEmpty { drafts[chatID].revise() }
            drafts[chatID].attachmentError = result.error
                ?? (sources.count > capacity ? "You can attach up to 20 files." : nil)
            changed()
        }
        changed()
    }
}

extension DraftAttachment {
    enum Source: Sendable {
        case file(URL)
        case png(Data)
    }
}

actor DraftAttachmentStaging {
    private static let maximumSize = 50 * 1_024 * 1_024

    func prepare(_ sources: [DraftAttachment.Source]) -> (attachments: [DraftAttachment], error: String?) {
        var attachments: [DraftAttachment] = []
        var errors: [String] = []
        for source in sources {
            do {
                attachments.append(try stage(source))
            } catch {
                errors.append(error.localizedDescription)
            }
        }
        return (attachments, errors.isEmpty ? nil : errors.joined(separator: "\n"))
    }

    nonisolated func trash(_ attachments: [DraftAttachment]) {
        guard !attachments.isEmpty else { return }
        Task.detached {
            for attachment in attachments { Self.trash(attachment.localURL.deletingLastPathComponent()) }
        }
    }

    private func stage(_ source: DraftAttachment.Source) throws -> DraftAttachment {
        let id = UUID().uuidString.lowercased()
        let directory = FileManager.default.temporaryDirectory
            .appending(path: "HausNovaComposer", directoryHint: .isDirectory)
            .appending(path: id, directoryHint: .isDirectory)
        switch source {
        case .file(let original):
            let scoped = original.startAccessingSecurityScopedResource()
            defer { if scoped { original.stopAccessingSecurityScopedResource() } }
            let filename = Self.safeFilename(original.lastPathComponent)
            let metadata = try original.resourceValues(forKeys: [.contentTypeKey, .isRegularFileKey, .fileSizeKey])
            guard metadata.isRegularFile == true, let size = metadata.fileSize else {
                throw PreparationError.unreadable(filename)
            }
            guard size <= Self.maximumSize else { throw PreparationError.tooLarge(filename) }
            let mediaType = metadata.contentType?.preferredMIMEType ?? "application/octet-stream"
            return try write(id: id, filename: filename, mediaType: mediaType, directory: directory) { url in
                try FileManager.default.copyItem(at: original, to: url)
            }
        case .png(let data):
            return try write(id: id, filename: "Pasted Image.png", mediaType: "image/png", directory: directory) { url in
                guard data.count <= Self.maximumSize else { throw PreparationError.tooLarge("Pasted Image.png") }
                try data.write(to: url, options: .atomic)
            }
        }
    }

    private func write(
        id: String, filename: String, mediaType: String, directory: URL, bytes: (URL) throws -> Void
    ) throws -> DraftAttachment {
        let localURL = directory.appending(path: filename, directoryHint: .notDirectory)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        do {
            try bytes(localURL)
            guard let size = try localURL.resourceValues(forKeys: [.fileSizeKey]).fileSize else {
                throw PreparationError.unreadable(filename)
            }
            guard size <= Self.maximumSize else { throw PreparationError.tooLarge(filename) }
            return DraftAttachment(
                id: id, filename: filename, mediaType: mediaType, localURL: localURL, sizeBytes: size)
        } catch {
            Self.trash(directory)
            throw error
        }
    }

    private static func safeFilename(_ name: String) -> String {
        let invalid = CharacterSet.controlCharacters.union(CharacterSet(charactersIn: "/\\"))
        var trimmed = name.components(separatedBy: invalid).joined(separator: "-")
            .trimmingCharacters(in: .whitespacesAndNewlines)
        while trimmed.utf8.count > 255 { trimmed.removeLast() }
        guard !trimmed.isEmpty, trimmed != ".", trimmed != ".." else { return "Attachment" }
        return trimmed
    }

    private static func trash(_ url: URL) {
        do {
            try FileManager.default.trashItem(at: url, resultingItemURL: nil)
        } catch {
            print("Couldn’t move a staged attachment to Trash", error.localizedDescription)
        }
    }

    private enum PreparationError: LocalizedError {
        case unreadable(String)
        case tooLarge(String)

        var errorDescription: String? {
            switch self {
            case .unreadable(let name): "Couldn’t read \(name)."
            case .tooLarge(let name): "\(name) is over the attachment size limit."
            }
        }
    }
}

extension TRPCClient {
    func uploadDraftAttachments(
        _ attachments: [DraftAttachment], serverID: String, chatID: String, sendNonce: String
    ) async throws -> [String] {
        var ids: [String] = []
        for attachment in attachments {
            let input = AttachmentReserve(
                chatId: chatID, filename: attachment.filename, mediaType: attachment.mediaType,
                nonce: "\(sendNonce):\(attachment.id)", serverId: serverID)
            let reservation: AttachmentReservation = try await IdempotentRetry.run {
                try await mutation("attachment.reserve", input: input)
            }
            guard attachment.sizeBytes <= reservation.maxSizeBytes else {
                throw AttachmentTransferError.server(
                    status: 413, message: "\(attachment.filename) is over the Server’s attachment size limit.")
            }
            if reservation.state != "ready" {
                let result = try await uploadAttachment(
                    serverID: serverID, attachmentID: reservation.attachmentId, fileURL: attachment.localURL)
                ids.append(result.attachment.id)
            } else {
                ids.append(reservation.attachmentId)
            }
        }
        return ids
    }
}

private struct AttachmentReserve: Encodable, Sendable {
    let chatId: String
    let filename: String
    let mediaType: String
    let nonce: String
    let serverId: String
}

private struct AttachmentReservation: Decodable {
    let attachmentId: String
    let maxSizeBytes: Int
    let state: String
}
