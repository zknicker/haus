import Foundation
import XCTest
import HausModels
@testable import HausTransport

final class TRPCAttachmentTests: XCTestCase {
    override func tearDown() {
        StubURLProtocol.requestHandler = nil
        super.tearDown()
    }

    func testAttachmentUploadUsesRawPutAndAppHeaders() async throws {
        let fileURL = FileManager.default.temporaryDirectory
            .appendingPathComponent("haus-upload-\(UUID().uuidString).txt")
        let bytes = Data("attachment bytes".utf8)
        try bytes.write(to: fileURL)
        defer { try? FileManager.default.removeItem(at: fileURL) }

        StubURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.httpMethod, "PUT")
            XCTAssertEqual(request.url?.path, "/attachments/srv_123/att_123")
            XCTAssertEqual(request.value(forHTTPHeaderField: "content-type"), "application/octet-stream")
            XCTAssertEqual(request.value(forHTTPHeaderField: "accept"), "application/json")
            XCTAssertEqual(request.value(forHTTPHeaderField: "content-length"), String(bytes.count))
            XCTAssertEqual(request.value(forHTTPHeaderField: "x-haus-product-version"), "1.2.3")
            XCTAssertEqual(request.value(forHTTPHeaderField: "x-haus-app-protocol-version"), "14")
            XCTAssertEqual(request.value(forHTTPHeaderField: "authorization"), "Bearer haus_access_test")
            let body = try XCTUnwrap(request.httpBody ?? request.httpBodyStream.flatMap(readBody))
            XCTAssertEqual(body, bytes)
            return response(
                data: Data(
                    #"{"attachment":{"filename":"notes.txt","id":"att_123","mediaType":"text/plain","sizeBytes":16},"idempotent":false}"#.utf8
                )
            )
        }

        let client = TRPCClient(
            config: AppConfig(
                serverOrigin: URL(string: "https://haus.test")!,
                productVersion: "1.2.3"
            ),
            sessionTokenProvider: StaticSessionTokenProvider(token: "haus_access_test"),
            session: makeStubSession(),
            streamSession: makeStubSession()
        )
        let result = try await client.uploadAttachment(
            serverID: "srv_123",
            attachmentID: "att_123",
            fileURL: fileURL
        )

        XCTAssertEqual(
            result,
            AttachmentUploadResult(
                attachment: AttachmentMetadata(
                    filename: "notes.txt",
                    id: "att_123",
                    mediaType: "text/plain",
                    sizeBytes: 16
                ),
                idempotent: false
            )
        )
    }

    func testAttachmentDownloadWritesBytesToSanitizedTempFilename() async throws {
        let bytes = Data("downloaded bytes".utf8)
        StubURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.httpMethod, "GET")
            XCTAssertEqual(request.url?.path, "/attachments/srv_123/att_123")
            XCTAssertEqual(request.value(forHTTPHeaderField: "x-haus-product-version"), "1.2.3")
            XCTAssertEqual(request.value(forHTTPHeaderField: "x-haus-app-protocol-version"), "14")
            XCTAssertEqual(request.value(forHTTPHeaderField: "authorization"), "Bearer haus_access_test")
            return response(headers: ["Content-Type": "text/plain"], data: bytes)
        }

        let client = TRPCClient(
            config: AppConfig(
                serverOrigin: URL(string: "https://haus.test")!,
                productVersion: "1.2.3"
            ),
            sessionTokenProvider: StaticSessionTokenProvider(token: "haus_access_test"),
            session: makeStubSession(),
            streamSession: makeStubSession()
        )
        let downloadedURL = try await client.downloadAttachment(
            serverID: "srv_123",
            attachmentID: "att_123",
            displayFilename: "../../notes\n.txt"
        )
        defer {
            try? FileManager.default.removeItem(
                at: downloadedURL.deletingLastPathComponent().deletingLastPathComponent()
            )
        }

        XCTAssertEqual(downloadedURL.lastPathComponent, "notes_.txt")
        XCTAssertEqual(try Data(contentsOf: downloadedURL), bytes)
        XCTAssertTrue(downloadedURL.path.contains("/HausAttachments/"))
    }

}
