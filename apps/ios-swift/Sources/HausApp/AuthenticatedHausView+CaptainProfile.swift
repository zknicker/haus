import HausModels
import HausUI
import SwiftUI

/// `HausSheet.captainProfile`: the one Captain profile every entry point opens.
extension AuthenticatedHausView {
    func captainProfileSheet(_ agentID: String) -> some View {
        CaptainProfileSheet(
            profile: store.captainProfile(agentID: agentID),
            actions: store.captainProfileActions(agentID: agentID),
            automations: store.canManageServer
                ? store.agentAutomations { router.open(route(forChatID: $0), from: .outside) }
                : nil,
            viewerZone: HumanTimezone.viewerZone(saved: store.settingsData?.viewer.timezone),
            stoppedClaims: store.agentStoppedClaims { openClaim($0) },
            onOpenTasks: { router.showTasks(captainID: agentID) }
        )
        .task(id: agentID) { await store.loadCaptainProfileChoices() }
    }
}
