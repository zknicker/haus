import SwiftUI

/// The message a long press lifted: what it said, the style its row drew in,
/// and where its shape sat on screen.
struct MessageLiftTarget: Identifiable, Equatable {
    let message: MessagePresentation
    let style: TranscriptStyle
    /// The shape's frame in window coordinates; nil lifts it centred, as a
    /// VoiceOver React or a pose change does.
    var frame: CGRect?

    var id: String { message.id }

    var layout: MessageRowLayout { MessageRowLayout(style: style, message: message) }

    /// The same lift with no place on screen, for a pose that laid the rows out anew.
    var unplaced: Self {
        var target = self
        target.frame = nil
        return target
    }
}

/// The coordinate space each transcript row is hosted in, whose origin
/// `TranscriptListView` reports with a long press.
enum TranscriptRowSpace {
    static let name = "transcriptRow"
}

/// Where each message's liftable shape sits in its row, written as rows lay
/// out and read when one is pressed. Rows live in table cells the screen
/// re-hosts, so the screen owns the registry and hands it to each row.
@MainActor
final class MessageLiftFrames {
    private var frames: [String: CGRect] = [:]
    private var waiting: (messageID: String, action: (CGRect) -> Void)?

    func record(_ frame: CGRect, for messageID: String) {
        frames[messageID] = frame
        guard let waiting, waiting.messageID == messageID else { return }
        self.waiting = nil
        waiting.action(frame)
    }

    /// Runs `action` once, the next time the message's row lays it out.
    func wait(for messageID: String, _ action: @escaping (CGRect) -> Void) {
        waiting = (messageID, action)
    }

    func stopWaiting() {
        waiting = nil
    }

    /// The shape's frame in `TranscriptRowSpace`.
    func frame(for messageID: String) -> CGRect? {
        frames[messageID]
    }

    /// The shape's frame on screen, given its row's.
    func frame(for messageID: String, inRow row: CGRect) -> CGRect? {
        frames[messageID].map { $0.offsetBy(dx: row.minX, dy: row.minY) }
    }
}

extension View {
    /// Records this view as the message's liftable shape.
    func reportsLiftFrame(_ messageID: String, to frames: MessageLiftFrames?) -> some View {
        onGeometryChange(for: CGRect.self) { proxy in
            proxy.frame(in: .named(TranscriptRowSpace.name))
        } action: { frame in
            frames?.record(frame, for: messageID)
        }
    }
}
