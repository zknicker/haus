import HausModels
import Testing
@testable import HausAppModel

@MainActor
@Suite("Router")
struct HausRouterTests {
    @Test("The tabs run Home, Inbox, Tasks, Drive, Activity, then Search")
    func tabOrder() {
        #expect(HausTab.allCases == [.home, .inbox, .tasks, .drive, .activity, .search])
    }

    @Test("A route opened inside a tab pushes onto that tab's stack")
    func insidePushes() {
        let router = HausRouter()
        router.selectedTab = .activity
        router.open(.channel(chatID: "chat_product"))
        router.open(.task(taskID: "task_1"))
        #expect(router.selectedTab == .activity)
        #expect(router.path(.activity) == [.channel(chatID: "chat_product"), .task(taskID: "task_1")])
        #expect(router.path(.tasks).isEmpty)
    }

    @Test("Opening the route already on top pushes nothing")
    func insideDeduplicates() {
        let router = HausRouter()
        router.open(.captain(agentID: "agent_1"))
        router.open(.captain(agentID: "agent_1"))
        #expect(router.path(.home) == [.captain(agentID: "agent_1")])
    }

    @Test(
        "A route opened from outside selects its tab and replaces that stack",
        arguments: [
            (HausRoute.captain(agentID: "agent_1"), HausTab.home),
            (.dm(chatID: "chat_dm"), .home),
            (.channel(chatID: "chat_product"), .home),
            (.task(taskID: "task_1"), .tasks),
            (.projectSettings(projectID: "project_product"), .home),
        ]
    )
    func outsideResets(route: HausRoute, tab: HausTab) {
        let router = HausRouter()
        router.selectedTab = tab == .home ? .activity : .home
        router.setPath([.task(taskID: "task_9"), .work(.chat("c"))], for: tab)
        router.open(route, from: .outside)
        #expect(router.selectedTab == tab)
        #expect(router.path(tab) == [route])
    }

    @Test("A route without a tab opens from outside in the current tab")
    func outsideTablessStaysInTab() {
        let router = HausRouter()
        router.selectedTab = .tasks
        router.open(.work(.task("task_1")), from: .outside)
        #expect(router.selectedTab == .tasks)
        #expect(router.path(.tasks) == [.work(.task("task_1"))])
    }

    @Test("A Captain route reveals its message in the Captain's conversation")
    func captainReveal() {
        let router = HausRouter()
        router.open(.captain(agentID: "agent_1", messageID: "m_3"), from: .outside)
        #expect(router.selectedTab == .home)
        #expect(router.revealedMessageID(in: .captain("agent_1")) == "m_3")
        #expect(router.visibleConversations == [.captain("agent_1")])
    }

    @Test("Search's hits open from outside in their own tabs, and settings open as a sheet over any tab")
    func tabsThatCannotHoldARoute() {
        let router = HausRouter()
        router.selectedTab = .search
        router.open(.dm(chatID: "chat_dm", messageID: "m_1"), from: .outside)
        #expect(router.selectedTab == .home)
        #expect(router.path(.home) == [.dm(chatID: "chat_dm", messageID: "m_1")])
        #expect(router.path(.search).isEmpty)

        router.selectedTab = .tasks
        router.open(.settings(.appInfo))
        #expect(router.selectedTab == .tasks)
        #expect(router.sheet == .settings)
        #expect(router.settingsPath == [.appInfo])
        #expect(router.path(.tasks).isEmpty)
    }

    @Test("Any open closes the sheet")
    func openClosesSheet() {
        let router = HausRouter()
        router.present(.askAnything)
        router.open(.task(taskID: "task_1"), from: .outside)
        #expect(router.sheet == nil)
    }

    @Test("A message id is revealed once, in its own conversation")
    func revealsMessage() {
        let router = HausRouter()
        router.open(.channel(chatID: "chat_product", messageID: "m_9"), from: .outside)
        #expect(router.revealedMessageID(in: .chat("chat_product")) == "m_9")
        #expect(router.revealedMessageID(in: .chat("chat_other")) == nil)
        router.finishReveal()
        #expect(router.revealedMessageID(in: .chat("chat_product")) == nil)

        router.open(.task(taskID: "task_1", messageID: "m_2"), from: .outside)
        #expect(router.revealedMessageID(in: .task("task_1")) == "m_2")
        router.open(.task(taskID: "task_2"))
        #expect(router.revealedMessageID(in: .task("task_1")) == nil)
    }

    @Test("Only the selected tab's top route is the visible conversation")
    func visibleConversation() {
        let router = HausRouter()
        router.selectedTab = .activity
        router.open(.channel(chatID: "chat_product"))
        router.open(.task(taskID: "task_1"))
        #expect(router.visibleConversations == [.task("task_1")])
        router.open(.work(.task("task_1")))
        #expect(router.visibleConversations.isEmpty)
        router.pop()
        router.selectedTab = .home
        #expect(router.visibleConversations.isEmpty)
        router.selectedTab = .activity
        #expect(router.visibleConversations == [.task("task_1")])
    }

    @Test("Stacked, only a tab's root shows the tab bar; every pushed screen hides it")
    func tabBarOnlyAtRoot() {
        let router = HausRouter()
        #expect(router.showsTabBar)
        router.open(.captain(agentID: "agent_1"))
        #expect(!router.showsTabBar)
        router.open(.work(.chat("chat_dm")))
        #expect(!router.showsTabBar)
        router.open(.pullRequest(PullRequestReading(number: 512, repository: "haus/haus", state: "draft", url: "u")))
        #expect(!router.showsTabBar)
        router.setPath([], for: .home)
        #expect(router.showsTabBar)

        router.open(.settings(.people))
        #expect(router.sheet == .settings)
        #expect(router.showsTabBar)
        #expect(router.showsAskAnything)
    }

    @Test("Split keeps the tab bar beside the selection; Search drops Ask anything")
    func splitAndSearchChrome() {
        let router = HausRouter()
        router.layout = .split
        router.open(.task(taskID: "task_1"))
        #expect(router.showsTabBar)
        #expect(router.showsAskAnything)
        router.open(.work(.task("task_1")))
        #expect(router.showsTabBar)
        router.selectedTab = .search
        #expect(router.showsTabBar)
        #expect(!router.showsAskAnything)
    }

    @Test("A Captain's Tasks open over its profile at the Tasks tab's root, among every active Task")
    func captainTasks() {
        let router = HausRouter()
        router.open(.task(taskID: "task_1"), from: .outside)
        router.selectedTab = .home
        router.openCaptainProfile("agt_forge")
        router.showTasks(captainID: "agt_forge")

        #expect(router.selectedTab == .tasks)
        #expect(router.path(.tasks).isEmpty)
        #expect(router.sheet == nil)
        #expect(router.tasksView == .all)
        #expect(router.tasksCaptainID == "agt_forge")
    }

    @Test("Switching Servers resets every stack; adopting the first Server does not")
    func serverSwitchResets() {
        let router = HausRouter()
        router.open(.task(taskID: "task_1"), from: .outside)
        router.adopt(serverID: "srv_a")
        #expect(router.path(.tasks) == [.task(taskID: "task_1")])
        router.present(.newProject)
        router.tasksView = .archived
        router.tasksCaptainID = "agt_forge"
        router.adopt(serverID: "srv_a")
        #expect(router.sheet == .newProject)
        router.adopt(serverID: "srv_b")
        #expect(router.paths.isEmpty)
        #expect(router.sheet == nil)
        #expect(router.tasksView == .mine)
        #expect(router.tasksCaptainID == nil)
        #expect(router.selectedTab == .tasks)
    }

    @Test("A stack written back by the NavigationStack replaces the router's")
    func setPathFromStack() {
        let router = HausRouter()
        router.open(.channel(chatID: "c"), from: .outside)
        router.setPath([], for: .home)
        #expect(router.paths[.home] == nil)
        #expect(router.topRoute == nil)
    }

    @Test("A conversation resolves to the Chat behind it")
    func conversationChatID() {
        let captain = { (agentID: String) in agentID == "agent_1" ? "chat_captain_1" : nil }
        let task = { (taskID: String) in taskID == "task_1" ? "chat_task_1" : nil }
        #expect(HausConversation.chat("c").chatID(captainChat: captain, taskChat: task) == "c")
        #expect(HausConversation.captain("agent_1").chatID(captainChat: captain, taskChat: task) == "chat_captain_1")
        #expect(HausConversation.captain("agent_2").chatID(captainChat: captain, taskChat: task) == nil)
        #expect(HausConversation.task("task_1").chatID(captainChat: captain, taskChat: task) == "chat_task_1")
    }
}
