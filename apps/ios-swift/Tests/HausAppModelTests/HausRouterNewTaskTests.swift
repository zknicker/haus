import HausModels
import Testing
@testable import HausAppModel

@MainActor
@Suite("Router: New Task")
struct HausRouterNewTaskTests {
    @Test("Split, compose selects the New Task screen beside the list, with no sheet")
    func splitSelects() {
        let router = HausRouter()
        router.layout = .split
        router.open(.captain(agentID: "agent_1"))
        router.composeTask()
        #expect(router.sheet == nil)
        #expect(router.selectedTab == .home)
        #expect(router.panes(.home) == .split(selection: .newTask, stack: []))
        #expect(router.visibleConversations.isEmpty)
        #expect(RouteScreen(.newTask) == .newTask)
    }

    @Test("Stacked, compose opens the Ask anything sheet and leaves the stack")
    func stackedPresentsSheet() {
        let router = HausRouter()
        router.open(.captain(agentID: "agent_1"))
        router.composeTask()
        #expect(router.sheet == .askAnything)
        #expect(router.path(.home) == [.captain(agentID: "agent_1")])
    }

    @Test("Split, compose on Tasks and Projects selects there, and beside a Task it closes Task mode")
    func otherTabs() {
        let router = HausRouter()
        router.layout = .split
        router.selectedTab = .tasks
        router.composeTask()
        #expect(router.panes(.tasks) == .split(selection: .newTask, stack: []))

        router.selectedTab = .activity
        router.open(.channel(chatID: "chat_product"))
        router.open(.task(taskID: "task_1"), from: .taskCard)
        router.composeTask()
        #expect(router.path(.activity) == [.newTask])
        #expect(router.panes(.activity) == .split(selection: .newTask, stack: []))
    }

    @Test("Selecting a row leaves the New Task screen, and compose again keeps it")
    func leaving() {
        let router = HausRouter()
        router.layout = .split
        router.composeTask()
        router.composeTask()
        #expect(router.path(.home) == [.newTask])
        router.open(.dm(chatID: "chat_dm"))
        #expect(router.path(.home) == [.dm(chatID: "chat_dm")])
    }

    @Test("The started Task takes the New Task screen's place in its tab")
    func startedReplaces() {
        let router = HausRouter()
        router.layout = .split
        router.composeTask()
        router.openStartedTask("task_1")
        #expect(router.selectedTab == .home)
        #expect(router.path(.home) == [.task(taskID: "task_1")])
        #expect(router.panes(.home) == .split(selection: .task(taskID: "task_1"), stack: []))
    }

    @Test("Folded, the New Task screen stacks with Back, and the started Task replaces it")
    func folded() {
        let router = HausRouter()
        router.layout = .split
        router.selectedTab = .tasks
        router.composeTask()
        router.layout = .stack
        #expect(router.panes(.tasks) == .stack([.newTask]))
        #expect(!router.showsTabBar)

        router.openStartedTask("task_1")
        #expect(router.path(.tasks) == [.task(taskID: "task_1")])

        router.layout = .split
        router.composeTask()
        router.layout = .stack
        router.pop()
        #expect(router.path(.tasks).isEmpty)
    }

    @Test("With no New Task screen left, the started Task opens in Tasks")
    func startedFromSheet() {
        let router = HausRouter()
        router.selectedTab = .activity
        router.composeTask()
        router.openStartedTask("task_1")
        #expect(router.sheet == nil)
        #expect(router.selectedTab == .tasks)
        #expect(router.path(.tasks) == [.task(taskID: "task_1")])
        #expect(router.path(.activity).isEmpty)
    }

    @Test("The started Task replaces the New Task screen in the tab that holds it")
    func startedElsewhere() {
        let router = HausRouter()
        router.layout = .split
        router.composeTask()
        router.selectedTab = .activity
        router.openStartedTask("task_1")
        #expect(router.selectedTab == .home)
        #expect(router.path(.home) == [.task(taskID: "task_1")])
    }
}
