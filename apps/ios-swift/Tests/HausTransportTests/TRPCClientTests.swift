import Foundation
import XCTest
import HausModels
@testable import HausTransport

final class TRPCClientTests: XCTestCase {
    override func tearDown() {
        StubURLProtocol.requestHandler = nil
        super.tearDown()
    }

    func testQueryUsesSinglePostAndAppHeaders() async throws {
        let session = makeStubSession()
        let expectedInput = QueryInput(serverID: "srv_123")
        StubURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.httpMethod, "POST")
            XCTAssertEqual(request.url?.path, "/trpc/server.list")
            XCTAssertEqual(request.value(forHTTPHeaderField: "content-type"), "application/json")
            XCTAssertEqual(request.value(forHTTPHeaderField: "x-haus-product-version"), "1.2.3")
            XCTAssertEqual(request.value(forHTTPHeaderField: "x-haus-app-protocol-version"), "16")
            XCTAssertEqual(request.value(forHTTPHeaderField: "authorization"), "Bearer haus_access_test")
            let body = try XCTUnwrap(request.httpBody ?? request.httpBodyStream.flatMap(readBody))
            XCTAssertEqual(
                try JSONDecoder().decode(QueryInput.self, from: body),
                expectedInput
            )
            return response(data: Data(#"{"result":{"data":{"count":2}}}"#.utf8))
        }

        let client = TRPCClient(
            config: AppConfig(
                serverOrigin: URL(string: "https://haus.test")!,
                productVersion: "1.2.3"
            ),
            sessionTokenProvider: StaticSessionTokenProvider(token: "haus_access_test"),
            session: session
        )
        let result: QueryOutput = try await client.query("server.list", input: expectedInput)

        XCTAssertEqual(result.count, 2)
    }

    func testMutationDecodesServerErrorEnvelope() async throws {
        StubURLProtocol.requestHandler = { _ in
            response(
                status: 401,
                data: Data(
                    #"{"error":{"message":"Sign in required","code":-32001,"data":{"code":"UNAUTHORIZED","path":"chat.send"}}}"#.utf8
                )
            )
        }
        let client = TRPCClient(
            config: AppConfig(serverOrigin: URL(string: "https://haus.test")!, productVersion: "test"),
            sessionTokenProvider: StaticSessionTokenProvider(token: nil),
            session: makeStubSession(),
            streamSession: makeStubSession()
        )

        do {
            let _: QueryOutput = try await client.mutation("chat.send")
            XCTFail("Expected a typed tRPC error")
        } catch let error as TRPCError {
            XCTAssertEqual(error.message, "Sign in required")
            XCTAssertEqual(error.code, -32001)
            XCTAssertEqual(error.httpStatus, 401)
            XCTAssertEqual(error.path, "chat.send")
            XCTAssertEqual(error.domainCode, "UNAUTHORIZED")
        }
    }

    func testMutationAppliesTheOperationTimeoutItIsGiven() async throws {
        var seenTimeouts: [TimeInterval] = []
        StubURLProtocol.requestHandler = { request in
            seenTimeouts.append(request.timeoutInterval)
            return response(data: Data(#"{"result":{"data":{"count":1}}}"#.utf8))
        }
        let client = TRPCClient(
            config: AppConfig(serverOrigin: URL(string: "https://haus.test")!, productVersion: "test"),
            sessionTokenProvider: StaticSessionTokenProvider(token: "token"),
            session: makeStubSession(),
            streamSession: makeStubSession()
        )

        let _: QueryOutput = try await client.mutation(
            "avatar.generate",
            input: QueryInput(serverID: "srv_123"),
            timeout: 180
        )
        let _: QueryOutput = try await client.mutation(
            "avatar.set",
            input: QueryInput(serverID: "srv_123")
        )

        XCTAssertEqual(seenTimeouts.first, 180)
        XCTAssertEqual(seenTimeouts.last, 60)
    }

    func testMutationSupportsSuccessfulUndefinedResult() async throws {
        StubURLProtocol.requestHandler = { request in
            XCTAssertEqual(request.url?.path, "/trpc/member.updateProfile")
            return response(data: Data(#"{"result":{}}"#.utf8))
        }
        let client = TRPCClient(
            config: AppConfig(serverOrigin: URL(string: "https://haus.test")!, productVersion: "test"),
            sessionTokenProvider: StaticSessionTokenProvider(token: "token"),
            session: makeStubSession(),
            streamSession: makeStubSession()
        )

        let _: TRPCNoContent = try await client.mutation(
            "member.updateProfile",
            input: UpdateHumanProfileInput(
                description: nil,
                displayName: "Zach",
                handle: "zach",
                serverID: "srv_123"
            )
        )
    }

    func testSubscriptionAcceptsEnvelopeAndBareFramesInOneStream() async throws {
        StubURLProtocol.requestHandler = { _ in
            let body = """
            data: {"id":"1","data":{"kind":"message","text":"enveloped"}}

            data: {"kind":"message","text":"bare"}

            event: return
            data:

            """
            return response(
                headers: ["Content-Type": "text/event-stream"],
                data: Data(body.utf8)
            )
        }
        let client = TRPCClient(
            config: AppConfig(serverOrigin: URL(string: "https://haus.test")!, productVersion: "test"),
            sessionTokenProvider: StaticSessionTokenProvider(token: "token"),
            session: makeStubSession(),
            streamSession: makeStubSession()
        )

        var values: [SubscriptionOutput] = []
        let stream: AsyncThrowingStream<SubscriptionOutput, Error> = client.subscribe(
            "chat.onMessageCreated",
            input: SubscriptionInput(serverID: "srv_123"),
            options: TRPCSubscriptionOptions(reconnect: false)
        )
        for try await value in stream {
            values.append(value)
        }

        XCTAssertEqual(values, [
            SubscriptionOutput(kind: "message", text: "enveloped"),
            SubscriptionOutput(kind: "message", text: "bare"),
        ])
    }

    func testSubscriptionCallsOnConnectedAfterEachReconnect() async throws {
        let callbackCount = SubscriptionCallbackCount()
        nonisolated(unsafe) var requestCount = 0
        StubURLProtocol.requestHandler = { request in
            requestCount += 1
            if requestCount == 1 {
                return response(
                    headers: ["Content-Type": "text/event-stream"],
                    data: Data()
                )
            }
            return response(
                headers: ["Content-Type": "text/event-stream"],
                data: Data("event: return\ndata:\n\n".utf8)
            )
        }
        let client = TRPCClient(
            config: AppConfig(serverOrigin: URL(string: "https://haus.test")!, productVersion: "test"),
            sessionTokenProvider: StaticSessionTokenProvider(token: "token"),
            session: makeStubSession(),
            streamSession: makeStubSession()
        )

        let stream: AsyncThrowingStream<SubscriptionOutput, Error> = client.subscribe(
            "chat.onMessageCreated",
            input: SubscriptionInput(serverID: "srv_123"),
            options: TRPCSubscriptionOptions(
                initialRetryDelayNanoseconds: 1,
                maximumRetryDelayNanoseconds: 1
            ),
            onConnected: {
                await callbackCount.increment()
            }
        )
        for try await _ in stream {}

        let connectedCount = await callbackCount.value
        XCTAssertEqual(requestCount, 2)
        XCTAssertEqual(connectedCount, 2)
    }

    func testSSEParserHandlesCommentsMultilineDataIDsAndRetry() {
        var parser = SSEParser()
        XCTAssertNil(parser.consume(line: ": a comment"))
        XCTAssertNil(parser.consume(line: "event: message"))
        XCTAssertNil(parser.consume(line: "id: first"))
        XCTAssertNil(parser.consume(line: "data: one"))
        XCTAssertNil(parser.consume(line: "data: two"))
        let first = parser.consume(line: "")
        XCTAssertEqual(
            first,
            ServerSentEvent(
                event: "message",
                data: "one\ntwo",
                id: "first",
                retryMilliseconds: nil
            )
        )

        XCTAssertNil(parser.consume(line: "retry: 2500"))
        XCTAssertNil(parser.consume(line: "data:"))
        let second = parser.consume(line: "")
        XCTAssertEqual(
            second,
            ServerSentEvent(
                event: nil,
                data: "",
                id: "first",
                retryMilliseconds: 2500
            )
        )
    }
}
