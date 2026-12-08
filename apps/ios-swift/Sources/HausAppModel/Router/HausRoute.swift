import HausModels

/// The six root tabs, in tab-bar order, after the desktop rail
/// (docs/plans/ios-desktop-parity.md, A4). Projects live in Home; the Inbox
/// is its own tab; Settings open from the viewer's avatar as a sheet.
public enum HausTab: String, CaseIterable, Hashable, Sendable {
    case home
    case inbox
    case tasks
    case drive
    case activity
    case search
}

/// A place the Work view lists pull requests and Files for.
public enum HausWorkPlace: Hashable, Sendable {
    case chat(String)
    case task(String)
}

/// A conversation a route shows, before the App resolves it to a Chat id.
public enum HausConversation: Hashable, Sendable {
    case chat(String)
    case captain(String)
    case task(String)
}

extension HausConversation {
    /// The Chat id behind the conversation, once the App can resolve it.
    public func chatID(captainChat: (String) -> String?, taskChat: (String) -> String?) -> String? {
        switch self {
        case let .chat(chatID): chatID
        case let .captain(agentID): captainChat(agentID)
        case let .task(taskID): taskChat(taskID)
        }
    }
}

/// Every screen a tab's stack can hold (specs/ios-app.md, Routes).
public enum HausRoute: Hashable, Sendable {
    /// A Captain's one shared chat, by its Captain (the web App's `/captain/<agentId>`).
    case captain(agentID: String, messageID: String? = nil)
    case channel(chatID: String, messageID: String? = nil)
    case dm(chatID: String, messageID: String? = nil)
    case task(taskID: String, messageID: String? = nil)
    case pullRequest(PullRequestReading)
    case work(HausWorkPlace)
    case driveFile(path: String)
    case settings(SettingsRoute)
    /// A Project's key and default Machine.
    case projectSettings(projectID: String)
    /// A Task not started yet: the Project, Machine and model chips over the
    /// composer, beside a split tab's list.
    case newTask
    /// One open Decision, full screen, over the Inbox tab's list.
    case decision(decisionID: String)

    /// The tab an outside open lands in. Nil opens in the current tab.
    /// Settings never land in a tab: the router presents them as a sheet.
    public var homeTab: HausTab? {
        switch self {
        case .captain, .dm, .channel, .projectSettings: .home
        case .decision: .inbox
        case .task: .tasks
        case .pullRequest, .work, .driveFile, .newTask, .settings: nil
        }
    }

    /// Chat routes give the bottom edge to the composer: no tab bar, no accessory.
    public var isChat: Bool {
        switch self {
        case .captain, .channel, .dm, .task, .newTask: true
        case .decision: true
        case .pullRequest, .work, .driveFile, .settings, .projectSettings: false
        }
    }

    /// The conversation on screen, the only one that may mark read or
    /// suppress a push.
    public var conversation: HausConversation? {
        switch self {
        case let .captain(agentID, _): .captain(agentID)
        case let .channel(chatID, _), let .dm(chatID, _): .chat(chatID)
        case let .task(taskID, _): .task(taskID)
        case .pullRequest, .work, .driveFile, .settings, .projectSettings, .newTask, .decision: nil
        }
    }

    /// The message the route reveals and highlights on arrival.
    public var revealedMessage: MessageReveal? {
        switch self {
        case let .channel(chatID, messageID?), let .dm(chatID, messageID?):
            MessageReveal(conversation: .chat(chatID), messageID: messageID)
        case let .captain(agentID, messageID?):
            MessageReveal(conversation: .captain(agentID), messageID: messageID)
        case let .task(taskID, messageID?):
            MessageReveal(conversation: .task(taskID), messageID: messageID)
        default:
            nil
        }
    }
}

/// A message to reveal once its conversation is on screen.
public struct MessageReveal: Hashable, Sendable {
    public let conversation: HausConversation
    public let messageID: String

    public init(conversation: HausConversation, messageID: String) {
        self.conversation = conversation
        self.messageID = messageID
    }
}

/// The one sheet the router may present.
public enum HausSheet: Hashable, Identifiable, Sendable {
    case askAnything
    case newProject
    case newCaptain
    case archivedProjects
    case chatDetails(HausConversation)
    case chatSearch(chatID: String?)
    /// A file the Task pane opens, over Task mode, which keeps its panes.
    case driveFile(path: String)
    /// Settings on their own stack (`HausRouter.settingsPath`), opened from
    /// the viewer's avatar or a settings link.
    case settings
    /// One Captain's profile, the only profile editor
    /// (docs/plans/ios-desktop-parity.md, B1).
    case captainProfile(agentID: String)

    public var id: Self { self }
}

/// What a push tap or a deep link asks the router for.
public enum RouterRequest: Hashable, Sendable {
    case open(HausRoute)
    /// A tab at its root, for a push the iPhone has no screen for.
    case root(HausTab)
}

/// Where an open comes from: a tap inside a tab, a Task's card in the
/// conversation on screen, or a push or deep link.
public enum RouteOrigin: Sendable {
    case inside
    /// Opens the Task over the conversation its card sits in, never in
    /// place of the selection (specs/ios-app.md, Task mode).
    case taskCard
    case outside
}
