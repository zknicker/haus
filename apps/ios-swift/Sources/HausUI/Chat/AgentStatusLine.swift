import SwiftUI

/// What the Agent is doing right now, or what it is when it is doing nothing.
/// It is words only: the avatar above it already wears the presence dot.
struct AgentStatusLine: View {
    let presence: AgentPresence
    var currentActivity: AgentActivityPresentation?

    var body: some View {
        HStack(spacing: 6) {
            Text(currentActivity?.title ?? presence.activityTitle)
                .font(.subheadline)
                .foregroundStyle(.secondary)
            if currentActivity != nil {
                ProgressView().controlSize(.mini)
            }
        }
    }
}

extension AgentPresence {
    var activityTitle: String {
        switch self {
        case .idle: "Online"
        case .working: "Working"
        case .error: "Error"
        case .offline: "Offline"
        case .stopped: "Stopped"
        }
    }
}
