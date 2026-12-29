import HausModels
import SwiftUI

/// One extra action in the Chat header's menu, such as Stop on a Captain DM. It shows above
/// the menu's own actions.
public struct ChatHeaderMenuAction: Identifiable, Sendable {
    public let id: String
    public let title: String
    /// A second line under the title, such as the model a Captain runs on.
    public let subtitle: String?
    public let systemImage: String
    public let isDestructive: Bool
    /// A disabled action still shows, to state where something stands.
    public let isEnabled: Bool
    public let perform: @MainActor @Sendable () -> Void

    public init(
        id: String,
        title: String,
        subtitle: String? = nil,
        systemImage: String,
        isDestructive: Bool = false,
        isEnabled: Bool = true,
        perform: @escaping @MainActor @Sendable () -> Void
    ) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.systemImage = systemImage
        self.isDestructive = isDestructive
        self.isEnabled = isEnabled
        self.perform = perform
    }

    /// What a channel's members change about it. Renaming and archiving are
    /// open to anyone; joining and leaving swap places.
    public static func channel(
        isMember: Bool,
        perform: @escaping @MainActor @Sendable (ChannelMenuCommand) -> Void
    ) -> [Self] {
        let commands: [ChannelMenuCommand] = [.rename, isMember ? .leave : .join, .archive]
        return commands.map { command in
            ChatHeaderMenuAction(
                id: "channel-\(command.rawValue)",
                title: command.title,
                systemImage: command.systemImage
            ) { perform(command) }
        }
    }

    /// Stop on a Captain DM, in the phase the Server's answers put it.
    static func captainStop(_ phase: CaptainStopPhase, confirm: @escaping @MainActor @Sendable () -> Void) -> Self {
        ChatHeaderMenuAction(
            id: "captain-stop",
            title: CaptainStopCopy.title(phase),
            systemImage: CaptainStopCopy.systemImage(phase),
            isDestructive: CaptainStopCopy.isActionable(phase),
            isEnabled: CaptainStopCopy.isActionable(phase),
            perform: confirm
        )
    }
}

public enum ChannelMenuCommand: String, Sendable {
    case rename
    case join
    case leave
    case archive

    var title: String {
        switch self {
        case .rename: "Rename…"
        case .join: "Join channel"
        case .leave: "Leave channel"
        case .archive: "Archive channel"
        }
    }

    var systemImage: String {
        switch self {
        case .rename: "pencil"
        case .join: "person.badge.plus"
        case .leave: "rectangle.portrait.and.arrow.right"
        case .archive: "archivebox"
        }
    }
}

/// The Chat canvas's header. With custom chrome it floats: a glass back circle, the centered
/// identity, and one two-line menu circle, with live work centered under the identity. A Captain
/// chat stacks its identity (`CaptainHeaderIdentity`) and the circles center on its mark, under
/// either chrome and at every width; under stock bars the system keeps Back and the header has no
/// back circle. A channel's bare hash or a person's avatar leads the name inline. With stock
/// chrome a channel's or person's identity and live work lead the column, and the system draws
/// Back and the actions (`ChatHeaderToolbar`).
/// While Server is unreachable the title reads "Connecting…" (`ConnectionOutage`).
struct ChatScreenHeader: View {
    static let identitySide: CGFloat = 28
    /// A channel's hash sits in the title's line at the title's size, with no box around it.
    static let channelGlyphSide: CGFloat = 17

    let chat: ChatDestination
    let isConnected: Bool
    let onBack: () -> Void
    let onOpenChatDetails: () -> Void
    let onOpenSearch: () -> Void
    let onOpenFiles: (@MainActor @Sendable () -> Void)?
    let onCall: (() -> Void)?
    let menuActions: [ChatHeaderMenuAction]
    @Binding var turnDetails: TurnDetailsFocus?

    @State private var showsOutage = false
    @Environment(\.chatHeaderShowsBack) private var showsBack
    @Environment(\.chatHeaderYieldsToolbar) private var yieldsToolbar
    @Environment(\.shellChrome) private var shellChrome
    @Environment(\.isDenseDetail) private var isDenseDetail
    #if os(iOS)
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    #endif
    @ScaledMetric(relativeTo: .subheadline) private var denseBand = HausDensity.headerBand
    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.headerAvatar
    @State private var stopTarget: CaptainStopTarget?
    @Environment(\.captainStop) private var captainStop

    var body: some View {
        Group {
            if isFloating { floatingRow } else { leadingRow }
        }
        .overlay(alignment: isFloating ? .bottom : .topLeading) { engagement }
        .connectionOutage(isConnected: isConnected, showsOutage: $showsOutage)
        .captainStopConfirmation($stopTarget)
    }

    private var floatingRow: some View {
        ChromeHeader(inset: 16, sides: stackedCaptain == nil ? .centered : .top) {
            if showsBack, shellChrome == .custom {
                GlassChromeButton(.system("chevron.left"), label: "Back", action: onBack)
            }
        } center: {
            identityButton
        } trailing: {
            ChatHeaderMenu(
                actions: placeActions,
                onCall: onCall,
                onOpenSearch: onOpenSearch,
                onOpenChatDetails: onOpenChatDetails
            )
        }
        .padding(.top, hasStatusBarAbove ? 0 : HausDensity.rowInset)
    }

    /// A dense detail column and a short screen have none, so the row keeps its own margin.
    private var hasStatusBarAbove: Bool {
        #if os(iOS)
        !isDense && verticalSizeClass != .compact
        #else
        !isDense
        #endif
    }

    private var leadingRow: some View {
        Group {
            if isDense {
                identityButton
                    .padding(.horizontal, HausDensity.listInset)
                    .frame(maxWidth: .infinity, minHeight: denseBand, alignment: .leading)
                    .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
            } else {
                ChromeHeader(inset: 20) {
                    identityButton
                } center: {
                    EmptyView()
                } trailing: {
                    EmptyView()
                }
            }
        }
        .toolbar {
            if !yieldsToolbar {
                ChatHeaderToolbar(
                    actions: placeActions,
                    onOpenFiles: onOpenFiles,
                    onCall: onCall,
                    onOpenSearch: onOpenSearch,
                    onOpenChatDetails: onOpenChatDetails
                )
            }
        }
    }

    private var identityButton: some View {
        Button(action: onOpenChatDetails) {
            if let agent = stackedCaptain {
                CaptainHeaderIdentity(agent: agent) {
                    titleText.hausFont(.chromeEmphasized)
                }
            } else {
                HStack(spacing: chat.kind.isChannel ? 5 : isDense ? 7 : 8) {
                    identity
                    title
                }
            }
        }
        .buttonStyle(.plain)
        .accessibilityHint("Shows details")
        // The header caps its text size like a navigation bar does, so a reader at an
        // accessibility size gets the system's enlarged preview on a long press instead.
        .accessibilityShowsLargeContentViewer {
            Text(chat.title)
        }
    }

    /// The caller's actions, with Stop first on a Captain DM.
    private var placeActions: [ChatHeaderMenuAction] {
        guard case .captainChat(let agent) = chat.kind,
              let phase = captainStop?.phase(agent.id)
        else { return menuActions }
        let target = CaptainStopTarget(id: agent.id, name: agent.name)
        return [.captainStop(phase) { stopTarget = target }] + menuActions
    }

    @ViewBuilder
    private var title: some View {
        if isDense {
            titleText.hausFont(.denseDetailTitle)
        } else {
            titleText.font(.system(size: 17, weight: .medium))
        }
    }

    private var titleText: some View {
        Text(showsOutage ? ConnectionOutage.title : chat.title)
            .foregroundStyle(showsOutage ? HausPlatformColor.mutedInk : HausPlatformColor.ink)
            .lineLimit(1)
            .contentTransition(.opacity)
            .animation(.easeOut(duration: 0.2), value: showsOutage)
            .accessibilityLabel(showsOutage ? "\(chat.title), connecting" : chat.title)
    }

    /// Live work: an overlay under the identity, so it never moves the transcript. Floating, it
    /// hangs from the row's bottom edge, whichever identity form set that edge.
    @ViewBuilder
    private var engagement: some View {
        if let chatID = chat.durableChat?.id {
            let gap: CGFloat = stackedCaptain == nil ? -4 : 6
            HeaderEngagement(
                chatID: chatID,
                style: chat.kind.engagementStyle,
                isCentered: isFloating,
                turnDetails: $turnDetails
            )
            .fixedSize(horizontal: false, vertical: true)
            .padding(.leading, isFloating ? 0 : isDense ? HausDensity.listInset : 20)
            .offset(y: isFloating ? gap : isDense ? denseBand + 4 : HausChrome.headerHeight - 4)
            .frame(height: isFloating ? 0 : nil, alignment: .top)
        }
    }

    /// The Captain whose chat shows the stacked identity, at every width and under either chrome.
    /// People and channels keep the inline identity, whose avatar or glyph sits in the title's line.
    private var stackedCaptain: AgentPresentation? {
        guard case .captainChat(let agent) = chat.kind else { return nil }
        return agent
    }

    /// The floating row: custom chrome, or a Captain chat's stacked identity under stock bars,
    /// where the system keeps Back in its bar and the menu is the header's own.
    private var isFloating: Bool {
        shellChrome == .custom || stackedCaptain != nil
    }

    @ViewBuilder
    private var identity: some View {
        let side = isDense ? denseMark : Self.identitySide
        switch chat.kind {
        case .channel:
            HausIcon(.channel, size: isDense ? denseMark * 0.8 : Self.channelGlyphSide, weight: 1.5)
                .foregroundStyle(HausPlatformColor.mutedInk)
                .accessibilityHidden(true)
        case .captainChat(let agent):
            CaptainAvatarMark(name: agent.name, url: agent.avatarURL, side: side)
        case .humanDirectMessage(let human):
            AvatarView(name: human.name, url: human.avatarURL, size: side)
        }
    }

    private var isDense: Bool {
        isDenseDetail && shellChrome == .stock
    }
}

extension EnvironmentValues {
    /// False where the Chat is the root of its pane, such as the content pane
    /// of a split tab: there is nothing behind it to go back to.
    @Entry public var chatHeaderShowsBack = true
}
