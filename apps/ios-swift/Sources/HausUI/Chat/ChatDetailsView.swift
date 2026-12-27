import SwiftUI

/// Details for the currently selected Chat, from the existing Chat and Server
/// snapshots: a channel's members, or a Captain's activity.
public struct ChatDetailsView: View {
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openCaptainProfile) private var openCaptainProfile

    private let chat: ChatDestination
    private let server: ServerPresentation
    private let membership: ChannelMembership?
    private let currentActivity: AgentActivityPresentation?
    private let loadAgentActivity: @Sendable (String) async throws -> [AgentActivityPresentation]
    private let agentWakePause: (String) -> AgentWakePausePresentation?
    private let stoppedClaims: AgentStoppedClaimsActions
    @State private var historyState = ActivityHistoryState.idle
    @State private var stoppedClaimsState = AgentStoppedClaimsState.loading

    /// - Parameter membership: a channel's members; nil for every other Chat.
    public init(
        chat: ChatDestination,
        server: ServerPresentation,
        membership: ChannelMembership? = nil,
        currentActivity: AgentActivityPresentation? = nil,
        loadAgentActivity: @escaping @Sendable (String) async throws -> [AgentActivityPresentation] = { _ in [] },
        agentWakePause: @escaping (String) -> AgentWakePausePresentation? = { _ in nil },
        stoppedClaims: AgentStoppedClaimsActions = .unavailable
    ) {
        self.stoppedClaims = stoppedClaims
        self.chat = chat
        self.server = server
        self.membership = membership
        self.currentActivity = currentActivity
        self.loadAgentActivity = loadAgentActivity
        self.agentWakePause = agentWakePause
    }

    public var body: some View {
        NavigationStack {
            List {
                Section {
                    hero
                }
                .listRowBackground(Color.clear)
                .listRowInsets(EdgeInsets())

                if let membership {
                    ChannelMembersSection(membership: membership)
                }

                if case .captainChat(let agent) = chat.kind {
                    activitySections(agent: agent)
                }
            }
#if os(iOS)
            .listStyle(.insetGrouped)
#else
            .listStyle(.inset)
#endif
            .navigationTitle("")
            .hausInlineNavigationTitle()
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
        .presentationDragIndicator(.visible)
        .presentationBackground(HausPlatformColor.groupedBackground)
        .task(id: agentID) { await loadHistory() }
    }

    /// The profile leads, so the activity section landing below it moves
    /// nothing. Nothing of the activity renders while its read is in flight:
    /// an unsettled read is not an empty one, so it appears once, with what it
    /// holds.
    @ViewBuilder
    private func activitySections(agent: AgentPresentation) -> some View {
        Section {
            Button {
                openCaptainProfile?(agent.id)
            } label: {
                Label("Captain Profile", systemImage: "person.crop.circle")
            }
            .accessibilityLabel("\(agent.name)'s profile")
        }

        if let wakePause = agentWakePause(agent.id) {
            Section {
                AgentWakePauseNotice(pause: wakePause)
            }
        }

        AgentStoppedClaimsSection(state: stoppedClaimsState) { item in
            stoppedClaims.open(item)
            dismiss()
        }

        switch historyState {
        case .idle, .loading:
            EmptyView()
        case .failed:
            Section("Recent activity") {
                ContentUnavailableView(
                    "Activity unavailable",
                    systemImage: "clock.badge.exclamationmark"
                )
            }
        case .loaded(let events) where events.isEmpty:
            Section("Recent activity") {
                Text("No recent activity")
                    .foregroundStyle(.secondary)
            }
        case .loaded(let events):
            Section("Recent activity") {
                ForEach(events) { event in
                    HStack(spacing: 12) {
                        activityMark(event.state)
                            .foregroundStyle(event.state.color)
                            .frame(width: 22)
                        Text(event.title)
                        Spacer(minLength: 8)
                        Text(
                            event.occurredAt,
                            format: .relative(presentation: .numeric, unitsStyle: .abbreviated)
                        )
                            .font(.caption)
                            .foregroundStyle(.secondary)
                    }
                    .accessibilityElement(children: .combine)
                }
            }
        }
    }

    private var agentID: String? {
        guard case .captainChat(let agent) = chat.kind else { return nil }
        return agent.id
    }

    private func loadHistory() async {
        guard let agentID else { return }
        historyState = .loading
        do {
            historyState = .loaded(try await loadAgentActivity(agentID))
        } catch is CancellationError {
            return
        } catch {
            historyState = .failed
        }
        do {
            stoppedClaimsState = .loaded(try await stoppedClaims.load(agentID))
        } catch is CancellationError {
            return
        } catch {
            stoppedClaimsState = .failed(error.localizedDescription)
        }
    }

    private var hero: some View {
        VStack(spacing: 12) {
            chatIdentity

            VStack(spacing: 4) {
                Text(chat.title)
                    .font(.title2.weight(.semibold))
                statusLine
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.top, 12)
        .padding(.bottom, 4)
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private var statusLine: some View {
        switch chat.kind {
        case .channel:
            Text("Channel · \(server.name)")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        case .captainChat(let agent):
            AgentStatusLine(presence: agent.presence, currentActivity: currentActivity)
        case .humanDirectMessage(let human):
            Text(human.handle.map { "Human · @\($0)" } ?? "Human")
                .font(.subheadline)
                .foregroundStyle(.secondary)
        }
    }

    @ViewBuilder
    private var chatIdentity: some View {
        switch chat.kind {
        case .channel:
            // The hero sits where a DM's circular Agent avatar sits, so it keeps
            // the circle.
            ChannelIconBox(size: 72, glyphSize: 32, shape: .circle)
        case .captainChat(let agent):
            AvatarView(
                name: agent.name,
                url: agent.avatarURL,
                presence: agent.presence,
                size: 72
            )
        case .humanDirectMessage(let human):
            AvatarView(name: human.name, url: human.avatarURL, presence: nil, size: 72)
        }
    }
}

private enum ActivityHistoryState {
    case idle
    case loading
    case loaded([AgentActivityPresentation])
    case failed
}

/// Work still running reads as a live dot; a settled state names itself.
@ViewBuilder
private func activityMark(_ state: AgentActivityState) -> some View {
    if let icon = state.icon {
        HausIcon(icon, size: 18, weight: 1.8)
    } else {
        Circle().frame(width: 9, height: 9)
    }
}

private extension AgentActivityState {
    var icon: HausIconName? {
        switch self {
        case .active: nil
        case .completed: .complete
        case .failed: .alert
        }
    }

    var color: Color {
        switch self {
        case .active: .yellow
        case .completed: .green
        case .failed: .gray
        }
    }
}

#Preview("Channel details") {
    ChatDetailsView(
        chat: .durableChat(ChatFixtures.chats[1]),
        server: ChatFixtures.server,
        membership: ChannelMembership(
            members: [ChannelPreviewFixtures.zach, ChannelPreviewFixtures.blippy],
            outsiders: [ChannelPreviewFixtures.tiny, ChannelPreviewFixtures.mia],
            viewer: ChannelPreviewFixtures.zach.member,
            add: { _ in },
            remove: { _ in }
        )
    )
}

#Preview("Agent details") {
    ChatDetailsView(
        chat: .durableChat(ChatFixtures.chats[3]),
        server: ChatFixtures.server
    )
}
