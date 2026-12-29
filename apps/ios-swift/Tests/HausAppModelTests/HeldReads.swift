import Foundation
import HausModels
import HausTransport

/// Requests that reach the transport and stay there until the test answers them, so a test can act
/// while a read is still running.
struct HeldReads {
    let client: TRPCClient
    private let started: AsyncStream<HeldRead>

    init() {
        let (stream, continuation) = AsyncStream.makeStream(of: HeldRead.self)
        started = stream
        HeldReadProtocol.started = continuation
        let configuration = URLSessionConfiguration.ephemeral
        configuration.protocolClasses = [HeldReadProtocol.self]
        client = TRPCClient(
            config: AppConfig(serverOrigin: URL(string: "https://haus.test")!, productVersion: "0.0.0"),
            sessionTokenProvider: StaticSessionTokenProvider(token: nil),
            session: URLSession(configuration: configuration),
            decoder: HausJSON.decoder()
        )
    }

    /// The next read to reach the Server.
    func next() async -> HeldRead {
        for await read in started { return read }
        preconditionFailure("The reads ended.")
    }

    /// Every read not taken by `next()`. Ends the stream.
    func rest() async -> [HeldRead] {
        HeldReadProtocol.started?.finish()
        return await started.reduce(into: []) { $0.append($1) }
    }
}

struct HeldRead: @unchecked Sendable {
    fileprivate let request: URLProtocol

    func answer(_ json: String) {
        let response = HTTPURLResponse(
            url: request.request.url!, statusCode: 200, httpVersion: nil,
            headerFields: ["Content-Type": "application/json"]
        )!
        request.client?.urlProtocol(request, didReceive: response, cacheStoragePolicy: .notAllowed)
        request.client?.urlProtocol(request, didLoad: Data(#"{"result":{"data":\#(json)}}"#.utf8))
        request.client?.urlProtocolDidFinishLoading(request)
    }

    func fail() {
        request.client?.urlProtocol(request, didFailWithError: URLError(.networkConnectionLost))
    }
}

private final class HeldReadProtocol: URLProtocol {
    nonisolated(unsafe) static var started: AsyncStream<HeldRead>.Continuation?

    override class func canInit(with request: URLRequest) -> Bool { true }
    override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
    override func startLoading() { Self.started?.yield(HeldRead(request: self)) }
    override func stopLoading() {}
}
