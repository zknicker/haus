import Foundation
import HausModels

/// A Captain the palette can open.
public struct SearchCaptain: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let avatarURL: URL?
    public let isWorking: Bool

    public init(id: String, name: String, avatarURL: URL? = nil, isWorking: Bool = false) {
        self.id = id
        self.name = name
        self.avatarURL = avatarURL
        self.isWorking = isWorking
    }
}

/// The result whose conversation the content pane shows beside Search.
public enum SearchSelection: Hashable, Sendable {
    case message(String)
    case chat(String)
    case captain(String)
    case task(String)
}

/// A Server member the palette can open a DM with.
public struct SearchPerson: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let handle: String?
    public let avatarURL: URL?

    public init(id: String, name: String, handle: String? = nil, avatarURL: URL? = nil) {
        self.id = id
        self.name = name
        self.handle = handle
        self.avatarURL = avatarURL
    }
}

/// A Task the viewer may read, from the Server's authorized Task lists.
public struct SearchTask: Identifiable, Hashable, Sendable {
    public let id: String
    public let shortID: String
    public let title: String
    public let disc: TaskDiscState
    /// The Captain whose crew the Task is.
    public let captain: SearchCaptain?
    /// The person who started the Task when no Captain did.
    public let person: SearchPerson?
    public let updatedAt: Date

    public init(
        id: String,
        shortID: String,
        title: String,
        disc: TaskDiscState,
        captain: SearchCaptain?,
        person: SearchPerson? = nil,
        updatedAt: Date
    ) {
        self.id = id
        self.shortID = shortID
        self.title = title
        self.disc = disc
        self.captain = captain
        self.person = person
        self.updatedAt = updatedAt
    }
}

/// A Project the palette can open the settings of.
public struct SearchProject: Identifiable, Hashable, Sendable {
    public let id: String
    public let key: String
    public let name: String
    public let appearance: ProjectAppearance

    public init(id: String, key: String, name: String, appearance: ProjectAppearance) {
        self.id = id
        self.key = key
        self.name = name
        self.appearance = appearance
    }
}

/// What the palette searches when a scope chip is on. `chat.search` returns
/// messages only; every other scope filters a list the Server already authorized.
public enum SearchScope: String, CaseIterable, Hashable, Sendable {
    case messages
    case tasks
    case captains
    case channels
    case projects
    case people

    public var title: String {
        switch self {
        case .messages: "Messages"
        case .tasks: "Tasks"
        case .captains: "Captains"
        case .channels: "Channels"
        case .projects: "Projects"
        case .people: "People"
        }
    }
}

/// The lists the palette searches locally. Nil lists have not loaded.
public struct SearchPaletteContent: Sendable {
    public let captains: [SearchCaptain]
    public let people: [SearchPerson]
    public let projects: [SearchProject]?
    public let tasks: [SearchTask]?

    public init(
        captains: [SearchCaptain],
        people: [SearchPerson],
        projects: [SearchProject]?,
        tasks: [SearchTask]?
    ) {
        self.captains = captains
        self.people = people
        self.projects = projects
        self.tasks = tasks
    }

    public static let empty = SearchPaletteContent(captains: [], people: [], projects: nil, tasks: nil)
}

/// Where the palette's rows and actions lead, owned by the App's router.
public struct SearchPaletteActions {
    public let onSelectCaptain: (String) -> Void
    /// Opens the Project's settings.
    public let onSelectProject: (String) -> Void
    public let onSelectTask: (String) -> Void
    /// A person without a DM opens the Server's People.
    public let onOpenPeople: () -> Void
    public let onNewTask: () -> Void
    public let onNewChannel: () -> Void
    public let onNewProject: () -> Void
    public let onGoToTasks: () -> Void
    public let onGoToSettings: () -> Void
    public let onClose: () -> Void
    /// Reads the Task lists the palette searches, when the tab appears.
    public let onAppear: () async -> Void

    public init(
        onSelectCaptain: @escaping (String) -> Void,
        onSelectProject: @escaping (String) -> Void,
        onSelectTask: @escaping (String) -> Void,
        onOpenPeople: @escaping () -> Void,
        onNewTask: @escaping () -> Void,
        onNewChannel: @escaping () -> Void,
        onNewProject: @escaping () -> Void,
        onGoToTasks: @escaping () -> Void,
        onGoToSettings: @escaping () -> Void,
        onClose: @escaping () -> Void,
        onAppear: @escaping () async -> Void
    ) {
        self.onSelectCaptain = onSelectCaptain
        self.onSelectProject = onSelectProject
        self.onSelectTask = onSelectTask
        self.onOpenPeople = onOpenPeople
        self.onNewTask = onNewTask
        self.onNewChannel = onNewChannel
        self.onNewProject = onNewProject
        self.onGoToTasks = onGoToTasks
        self.onGoToSettings = onGoToSettings
        self.onClose = onClose
        self.onAppear = onAppear
    }

    public static var preview: SearchPaletteActions {
        SearchPaletteActions(
            onSelectCaptain: { _ in }, onSelectProject: { _ in }, onSelectTask: { _ in }, onOpenPeople: {},
            onNewTask: {}, onNewChannel: {}, onNewProject: {}, onGoToTasks: {}, onGoToSettings: {}, onClose: {},
            onAppear: {}
        )
    }
}

/// One palette action with its glyph.
enum SearchPaletteAction: CaseIterable, Hashable, Sendable {
    case newTask
    case newChannel
    case newProject
    case goToTasks
    case goToSettings

    var title: String {
        switch self {
        case .newTask: "New task"
        case .newChannel: "New channel"
        case .newProject: "New project"
        case .goToTasks: "Go to tasks"
        case .goToSettings: "Go to settings"
        }
    }

    var systemImage: String {
        switch self {
        case .newTask: "square.and.pencil"
        case .newChannel: "number"
        case .newProject: "folder"
        case .goToTasks: "checklist"
        case .goToSettings: "gearshape"
        }
    }
}
