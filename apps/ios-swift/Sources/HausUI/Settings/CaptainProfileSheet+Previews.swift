#if DEBUG
import HausModels
import SwiftUI

extension CaptainProfilePresentation {
    static func fixture(_ agent: SettingsAgent = SettingsFixtures.blippy, canEdit: Bool = true) -> Self {
        CaptainProfilePresentation(
            agent: agent,
            canEdit: canEdit,
            chosenColor: "#0d9488",
            resolvedColor: "#0d9488",
            home: CaptainProfileChoice(id: "project-product", name: "product"),
            projects: [
                CaptainProfileChoice(id: "project-haus", name: "haus"),
                CaptainProfileChoice(id: "project-product", name: "product"),
            ],
            machineID: "computer-preview",
            machines: [
                CaptainMachineChoice(id: "computer-preview", name: "Zach\u{2019}s MacBook Pro", isOnline: true),
                CaptainMachineChoice(id: "computer-mini", name: "Mac mini", isOnline: false),
            ],
            created: "Dec 7, 2026 by Zach"
        )
    }
}

extension CaptainProfileActions {
    static let preview = CaptainProfileActions(
        saveIdentity: { _, _, _ in },
        loadVoice: { AgentConversationStyle(conversationStyle: nil, signatureEmoji: nil) },
        saveVoice: { _, _ in AgentConversationStyle(conversationStyle: nil, signatureEmoji: nil) },
        setColor: { _ in },
        setHome: { _ in },
        loadMachine: { throw CancellationError() },
        setMachine: { _, _ in throw CancellationError() },
        saveRuntime: { _ in },
        saveAvatar: { _ in },
        generateAvatar: { _ in throw CancellationError() },
        restart: {},
        reset: { _ in },
        delete: {}
    )
}

extension CaptainProfileSheet {
    static func preview(canEdit: Bool = true) -> CaptainProfileSheet {
        CaptainProfileSheet(
            profile: .fixture(canEdit: canEdit),
            actions: .preview,
            automations: canEdit ? .preview : nil,
            viewerZone: .current,
            stoppedClaims: .unavailable,
            onOpenTasks: {}
        )
    }
}

#Preview("Captain profile") {
    CaptainProfileSheet.preview()
}

#Preview("Captain profile, Member") {
    CaptainProfileSheet.preview(canEdit: false)
}

#Preview("Captain profile, accessibility type") {
    CaptainProfileSheet.preview()
        .dynamicTypeSize(.accessibility3)
}
#endif
