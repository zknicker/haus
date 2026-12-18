import Foundation
import HausModels
import HausTransport
import UniformTypeIdentifiers

/// One folder or file directly inside a Drive folder.
package struct DriveRow: Sendable, Equatable {
    package enum Kind: Sendable, Equatable {
        case folder(fileCount: Int)
        case file(revisionID: String, sizeBytes: Int)
    }

    package let path: String
    package let name: String
    package let kind: Kind
    package var isFolder: Bool { if case .folder = kind { true } else { false } }

    package var detail: String {
        switch kind {
        case .folder(let count): count == 1 ? "1 file" : "\(count) files"
        case .file(_, let size): ByteCountFormatter.string(fromByteCount: Int64(size), countStyle: .file)
        }
    }
}

/// Drive reads and writes for the signed-in Server. Every write names the folder on screen,
/// so a stale view moves or uploads against the folder the person saw.
extension Conversation {
    package func driveRows(in folder: String) async throws -> [DriveRow] {
        let serverID = try driveServer()
        guard let input = ArtifactListInput(serverID: serverID, limit: 200, order: .name, prefix: folder) else {
            throw DriveWriteError(message: "This folder name is too long.")
        }
        let page = try await client.call(DriveProcedures.list, input)
        let folders = page.folders.map {
            DriveRow(path: $0.path, name: $0.name, kind: .folder(fileCount: $0.fileCount))
        }
        let files = page.artifacts.map {
            DriveRow(path: $0.metadata.path, name: $0.metadata.filename,
                kind: .file(revisionID: $0.metadata.revisionID, sizeBytes: $0.metadata.sizeBytes))
        }
        let order: (DriveRow, DriveRow) -> Bool = { $0.name.localizedStandardCompare($1.name) == .orderedAscending }
        return folders.sorted(by: order) + files.sorted(by: order)
    }

    /// Moves every row into `folder` in one Server transaction and returns how many files changed path.
    package func driveMove(_ rows: [DriveRow], to folder: String) async throws -> Int {
        let serverID = try driveServer()
        let items = rows.filter { $0.path != folder && !folder.hasPrefix($0.path + "/") }.map { row in
            if case .file(let revision, _) = row.kind { MoveItem(path: row.path, baseRevisionID: revision) }
            else { MoveItem(path: row.path, baseRevisionID: nil) }
        }
        guard !items.isEmpty else { return 0 }
        let result: MoveResult = try await client.mutation(
            "artifact.moveMany", input: MoveInput(items: items, serverID: serverID, toFolder: folder))
        return result.movedCount
    }

    /// Publishes local files into `folder`, one raw upload each, and returns the new paths.
    package func driveUpload(_ files: [URL], into folder: String) async throws -> [String] {
        let serverID = try driveServer()
        var paths: [String] = []
        for file in files {
            let values = try file.resourceValues(forKeys: [.isRegularFileKey, .contentTypeKey])
            guard values.isRegularFile == true else {
                throw DriveWriteError(message: "\(file.lastPathComponent) isn’t a file.")
            }
            let name = file.lastPathComponent.replacingOccurrences(of: "/", with: "-")
            let path = folder.isEmpty ? name : folder + "/" + name
            var components = URLComponents(
                url: serverOrigin.appending(path: "artifacts/\(serverID)/publish"), resolvingAgainstBaseURL: false)
            let type = values.contentType?.preferredMIMEType ?? "application/octet-stream"
            components?.queryItems = [
                URLQueryItem(name: "path", value: path),
                URLQueryItem(name: "request_id", value: "upl_" + UUID().uuidString.lowercased()),
                URLQueryItem(name: "content_type", value: type),
            ]
            guard let url = components?.url else { throw DriveWriteError(message: "Couldn’t name \(name).") }
            var request = URLRequest(url: url)
            request.httpMethod = "PUT"
            request.setValue("application/octet-stream", forHTTPHeaderField: "Content-Type")
            request.setValue("application/json", forHTTPHeaderField: "Accept")
            let token = try await auth.readAccessToken()
            for (header, value) in AppConfig(serverOrigin: serverOrigin, productVersion: "0.0.0")
                .headers(sessionToken: token) {
                request.setValue(value, forHTTPHeaderField: header)
            }
            let scoped = file.startAccessingSecurityScopedResource()
            defer { if scoped { file.stopAccessingSecurityScopedResource() } }
            let (data, response) = try await URLSession.shared.upload(for: request, fromFile: file)
            guard let status = (response as? HTTPURLResponse)?.statusCode, (200..<300).contains(status) else {
                let reason = try? JSONDecoder().decode(ServerMessage.self, from: data).message
                throw DriveWriteError(message: reason ?? "Couldn’t upload \(name).")
            }
            paths.append(path)
        }
        return paths
    }

    private func driveServer() throws -> String {
        guard let id = server?.id, scope.isActive(id) else {
            throw DriveWriteError(message: "Haus isn’t connected.")
        }
        return id
    }
}

package struct DriveWriteError: LocalizedError, Sendable {
    let message: String
    package var errorDescription: String? { message }
}

private struct MoveItem: Encodable, Sendable {
    let path: String
    let baseRevisionID: String?

    enum CodingKeys: String, CodingKey {
        case path
        case baseRevisionID = "base_revision_id"
    }
}

private struct MoveInput: Encodable, Sendable {
    let items: [MoveItem]
    let serverID: String
    let toFolder: String

    enum CodingKeys: String, CodingKey {
        case items
        case serverID = "serverId"
        case toFolder = "to_folder"
    }
}

private struct MoveResult: Decodable, Sendable {
    let movedCount: Int

    enum CodingKeys: String, CodingKey { case movedCount = "moved_count" }
}

private struct ServerMessage: Decodable { let message: String }
