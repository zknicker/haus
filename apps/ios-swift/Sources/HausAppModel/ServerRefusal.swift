import Foundation
import HausModels
import HausTransport

/// The Server's own words for refusing a write, ready to show as they are.
public struct ServerRefusal: LocalizedError, Equatable {
    public let message: String

    public var errorDescription: String? { message }
}

extension TRPCClient {
    /// Calls a write a form or menu waits on, failing with the Server's words.
    func write<Input, Output>(_ procedure: HausProcedure<Input, Output>, _ input: Input) async throws -> Output {
        do {
            return try await call(procedure, input)
        } catch let error as TRPCError {
            throw ServerRefusal(message: error.message)
        }
    }
}
