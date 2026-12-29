import HausAppModel
import HausModels
import HausTransport
import HausUI
import SwiftUI

struct AuthenticatedHausView: View {
    @State var store: HausStore
    @State var router = HausRouter()
    @State var pullRequestOpening = PullRequestOpening()
    @State var agentCall: AgentCallRequest?
    @State var ask = AskAnythingDraft()
    /// What screens hold across a fold or unfold, which remounts every tab.
    @State var poseCarry = PoseCarry()
    /// Which bars the shell draws, resolved before the first frame (`ShellChromeScope`).
    let shellChrome: ShellChrome
    /// The chrome the tab stacks were built under; a change rebuilds them.
    @State var mountedChrome: ShellChrome
    /// The bottom safe area without the keyboard, for the chrome's clearance.
    @State var deviceBottomInset: CGFloat = 0
    /// Whether scrolling the selected tab's root has folded the chrome.
    /// iOS reaches `.active` through `.inactive` from both a real suspension and
    /// a Control Center pull or app-switcher peek. Only the first is a stale
    /// cache, so the refresh waits for a phase run that actually backgrounded.
    @State private var hasBackgrounded = false
    /// The opening entrance plays once, on the screen the initial load mounts.
    @State private var openingEntranceFinished = false
    /// Why the Server refused the channel menu's last change.
    @State var channelFailure: String?
    let push = PushNotifications.shared
    @AppStorage("appearancePreference") var appearanceRawValue = AppearancePreference.system.rawValue
    @Environment(\.scenePhase) private var scenePhase

    init(session: AppSession, authClient: NativeAuthClient, shellChrome: ShellChrome) {
        _store = State(initialValue: HausStore(session: session, authClient: authClient))
        self.shellChrome = shellChrome
        _mountedChrome = State(initialValue: shellChrome)
    }

    var body: some View {
        Group {
            switch store.state {
            case .idle, .loading:
                HausOpeningView()
            case .failed(let message):
                ContentUnavailableView {
                    Label("Haus is unavailable", systemImage: "wifi.exclamationmark")
                } description: {
                    VStack(spacing: 4) {
                        Text("Haus couldn't reach your Server. Check your connection and try again.")
                        Text(message)
                            .font(.footnote)
                            .foregroundStyle(.tertiary)
                    }
                } actions: {
                    Button("Try again") { Task { await store.retry() } }
                        .buttonStyle(.borderedProminent)
                }
            case .loaded:
                loadedContent
                    .environment(\.opensWithEntrance, !openingEntranceFinished)
                    .environment(\.reactionStickers, store.reactionStickers)
                    .environment(\.chatEngagementSource, store.chatEngagementSource)
                    .environment(\.stoppedAgentSource, store.stoppedAgentSource)
                    .environment(\.captainStop, store.captainStopControl)
                    .environment(\.liveTaskDisc, LiveTaskDisc { [tasks = store.tasks] id in
                        tasks.record(taskID: id).map(TaskDiscState.init)
                    })
                    .onChange(of: router.topRoute) { openingEntranceFinished = true }
            }
        }
        .task { await store.start() }
        .onAppear(perform: installTranscriptRoutes)
        .sheet(item: $agentCall) { request in AgentCallView(request: request, client: store.client) }
        .onChange(of: scenePhase, initial: true) { _, phase in
            applyReadForeground(phase)
            switch phase {
            case .background:
                hasBackgrounded = true
            case .active:
                Task { await push.clearDelivered(openedChatIDs: push.viewingChatIDs) }
                guard hasBackgrounded else {
                    Task { await store.refreshIconBadge() }
                    return
                }
                hasBackgrounded = false
                Task {
                    await store.resumeAfterForeground()
                    await push.refreshAuthorization()
                }
            default:
                break
            }
        }
    }

    /// Erased so `body`'s modifiers never stack on this one's (see
    /// `adaptiveStack`).
    private var loadedContent: AnyView {
        AnyView(loadedShell)
    }

    private var loadedShell: some View {
        tabShell
            .environment(\.chatPeek, store.chatPeekSource)
            .environment(\.captainAvatarColors, store.agents.reduce(into: [URL: Color]()) { colors, agent in
                if let url = store.resolvedAvatarURL(agent.avatarURL) {
                    colors[url] = AgentTint(hex: agent.resolvedColor).color
                }
            })
            .onChange(of: store.activeServer?.id, initial: true) { _, serverID in
                router.adopt(serverID: serverID)
            }
            .task(id: visibleChatIDs) { await showVisibleChats(visibleChatIDs) }            .onChange(of: store.iconBadgeCount, initial: true) { _, count in
                push.updateBadge(unreadChatCount: count)
            }
            .task { await push.attach(store) }
            .onAppear {
                push.taps.mount()
                Task { await routePendingPush() }
            }
            .onDisappear { push.taps.unmount() }
            .onChange(of: push.taps.pending) { Task { await routePendingPush() } }
            .alert("Can't open that", isPresented: openFailurePresented) {
                Button("OK", action: clearOpenFailure)
            } message: {
                Text(push.taps.notice ?? "Try again.")
            }
            .preferredColorScheme(preferredColorScheme)
            .seasonalIconOffer()
            .task {
                guard !openingEntranceFinished else { return }
                try? await Task.sleep(for: .seconds(1.2))
                openingEntranceFinished = true
            }
    }

    var appearanceBinding: Binding<AppearancePreference> {
        Binding(
            get: { AppearancePreference(rawValue: appearanceRawValue) ?? .system },
            set: { appearanceRawValue = $0.rawValue }
        )
    }

    private var preferredColorScheme: ColorScheme? {
        (AppearancePreference(rawValue: appearanceRawValue) ?? .system).colorScheme
    }

    private var openFailurePresented: Binding<Bool> {
        Binding(
            get: { push.taps.notice != nil || pullRequestOpening.hasFailed },
            set: { if !$0 { clearOpenFailure() } }
        )
    }

    private func clearOpenFailure() {
        push.taps.clearNotice()
        pullRequestOpening.clearFailure()
    }
}
