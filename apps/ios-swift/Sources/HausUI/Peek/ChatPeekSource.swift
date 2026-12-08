import SwiftUI

/// What a row's peek reads: the latest messages of the chat a row opens, in
/// the style that chat draws them, and how to fetch them when none are held.
public struct ChatPeekSource {
    let transcript: (HomeRowTarget) -> ChatPeekTranscript?
    let load: (HomeRowTarget) async -> Void

    public init(
        transcript: @escaping (HomeRowTarget) -> ChatPeekTranscript?,
        load: @escaping (HomeRowTarget) async -> Void
    ) {
        self.transcript = transcript
        self.load = load
    }
}

/// A chat's held page for a peek. Nil `messages` means not read yet.
public struct ChatPeekTranscript {
    let messages: [MessagePresentation]?
    let style: TranscriptStyle

    init(messages: [MessagePresentation]?, style: TranscriptStyle) {
        self.messages = messages
        self.style = style
    }

    /// A chat's page, drawn the way its chat screen draws it.
    public static func chat(_ messages: [MessagePresentation]?, kind: ChatKind) -> Self {
        Self(messages: messages, style: kind.transcriptStyle)
    }

    /// A Task chat's page: its agent's words as prose.
    public static func task(_ messages: [MessagePresentation]?, agentID: String?, tint: AgentTint?) -> Self {
        Self(messages: messages, style: TranscriptStyle.assistant.owned(by: agentID, tint: tint))
    }
}

extension EnvironmentValues {
    @Entry public var chatPeek: ChatPeekSource?
}
