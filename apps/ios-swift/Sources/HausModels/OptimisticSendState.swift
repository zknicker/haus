import Foundation

/// Where one optimistic row stands. App-local: a failed send is never written
/// into durable Chat history, it stays the viewer's own row until they retry
/// or delete it.
public enum OptimisticSendState: Equatable, Sendable {
    case sending
    /// The send did not reach Server. The row keeps its content, target, and
    /// nonce, so a retry replays exactly the send that failed.
    case failed
    /// Server refused the send and said why in words for the reader, such as
    /// an @mention of a Captain outside the chat's Project. The row keeps
    /// what `failed` keeps.
    case refused(String)

    /// Failed or refused: the row waits for the reader to retry or delete it.
    public var isFailed: Bool {
        switch self {
        case .sending: false
        case .failed, .refused: true
        }
    }

    /// Server's reason, for a refused send.
    public var refusal: String? {
        if case .refused(let reason) = self { reason } else { nil }
    }
}

/// An optimistic row the send transitions can move between states.
public protocol OptimisticSendRow {
    var nonce: String { get }
    var sendState: OptimisticSendState { get set }
}

extension OptimisticMessageRow {
    /// Marks a row failed, or refused when Server gave a `refusal`. False when
    /// no row has the nonce: the reader deleted it, or the durable row already
    /// retired it.
    @discardableResult
    public static func markFailed<Row: OptimisticSendRow>(
        nonce: String,
        refusal: String? = nil,
        in rowsByKey: inout [String: [Row]]
    ) -> Bool {
        for key in rowsByKey.keys {
            guard let index = rowsByKey[key]?.firstIndex(where: { $0.nonce == nonce }) else { continue }
            rowsByKey[key]?[index].sendState = refusal.map(OptimisticSendState.refused) ?? .failed
            return true
        }
        return false
    }

    /// Moves a failed row back to sending and returns it with its key, for a
    /// retry. Nil unless the row is failed: a second tap while the retry is in
    /// flight must not send it twice.
    public static func beginRetry<Row: OptimisticSendRow>(
        nonce: String,
        in rowsByKey: inout [String: [Row]]
    ) -> (key: String, row: Row)? {
        for key in rowsByKey.keys {
            guard let index = rowsByKey[key]?.firstIndex(where: { $0.nonce == nonce }),
                  rowsByKey[key]?[index].sendState.isFailed == true
            else { continue }
            rowsByKey[key]?[index].sendState = .sending
            return rowsByKey[key].map { (key, $0[index]) }
        }
        return nil
    }

    /// Removes a failed row the reader deleted. Only a failed row can be
    /// deleted; one in flight belongs to its send.
    @discardableResult
    public static func removeFailed<Row: OptimisticSendRow>(
        nonce: String,
        in rowsByKey: inout [String: [Row]]
    ) -> Row? {
        for key in rowsByKey.keys {
            guard let index = rowsByKey[key]?.firstIndex(where: { $0.nonce == nonce }),
                  rowsByKey[key]?[index].sendState.isFailed == true,
                  let row = rowsByKey[key]?.remove(at: index)
            else { continue }
            if rowsByKey[key]?.isEmpty == true { rowsByKey.removeValue(forKey: key) }
            return row
        }
        return nil
    }
}
