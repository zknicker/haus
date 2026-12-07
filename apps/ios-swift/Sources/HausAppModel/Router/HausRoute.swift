import HausModels

/// The five root tabs, in tab-bar order (specs/ios-app.md, Shell).
public enum HausTab: String, CaseIterable, Hashable, Sendable {
    case home
    case projects
    case tasks
    case you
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
    /// The Inbox: the viewer's open Decisions.
    case inbox
    /// One open Decision, full screen, over the Inbox.
    case decision(decisionID: String)

    /// The tab an outside open lands in. Nil opens in the current tab.
    public var homeTab: HausTab? {
        switch self {
        case .captain, .dm, .inbox, .decision: .home
        case .channel, .projectSettings: .projects
        case .task: .tasks
        case .settings: .you
        case .pullRequest, .work, .driveFile, .newTask: nil
        }
    }

    /// Chat routes give the bottom edge to the composer: no tab bar, no accessory.
    public var isChat: Bool {
        switch self {
        case .captain, .channel, .dm, .task, .newTask: true
        case .decision: true
        case .pullRequest, .work, .driveFile, .settings, .projectSettings, .inbox: false
        }
    }

    /// The conversation on screen, the only one that may mark read or
    /// suppress a push.
    public var conversation: HausConversation? {
        switch self {
        case let .captain(agentID, _): .captain(agentID)
        case let .channel(chatID, _), let .dm(chatID, _): .chat(chatID)
        case let .task(taskID, _): .task(taskID)
        case .pullRequest, .work, .driveFile, .settings, .projectSettings, .newTask, .inbox, .decision: nil
        }
    }

    /// The stack an outside open puts on its tab's root: a Decision sits over
    /// the Inbox, so Back reaches the rest of what needs the person.
    public var outsideStack: [HausRoute] {
        if case .decision = self { [.inbox, self] } else { [self] }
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
