import Foundation

/// One Task chat row: a message in the assistant layout with the centered
/// time that leads each turn. Where the Task started lives in its Details.
enum TaskTranscriptItem: Identifiable, Equatable {
    case message(MessageTimelineEntry)

    var id: String {
        switch self {
        case .message(let entry): entry.id
        }
    }

    var isPending: Bool {
        message?.isPending ?? false
    }

    var message: MessagePresentation? {
        if case .message(let entry) = self { return entry.message }
        return nil
    }

    static func items(
        messages: [MessagePresentation],
        style: TranscriptStyle = .assistant,
        calendar: Calendar = .current
    ) -> [TaskTranscriptItem] {
        MessageTimelineProjection.entries(for: messages, style: style, calendar: calendar).map(TaskTranscriptItem.message)
    }
}

@MainActor
final class TaskTranscriptProjection {
    private struct Inputs: Equatable {
        let messages: [MessagePresentation]
        let style: TranscriptStyle
    }

    private var inputs: Inputs?
    private(set) var items: [TaskTranscriptItem] = []
    private(set) var messageIDs: [String] = []
    private(set) var imagePages: [MessageAttachmentPresentation] = []

    func update(
        messages: [MessagePresentation],
        style: TranscriptStyle = .assistant
    ) {
        let next = Inputs(messages: messages, style: style)
        guard next != inputs else { return }
        inputs = next
        items = TaskTranscriptItem.items(messages: messages, style: style)
        messageIDs = messages.map(\.id)
        imagePages = AttachmentImagePages.pages(in: messages)
    }
}
