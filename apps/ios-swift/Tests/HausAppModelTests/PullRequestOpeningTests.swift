import HausModels
import Testing
@testable import HausAppModel

/// Each tap runs to its first wait before the test goes on (`Task.immediate`), so what the test
/// does next happens while the tap waits. Serialized: the held reads share one protocol class.
@MainActor
@Suite("Opening a Task's pull request", .serialized, .timeLimit(.minutes(1)))
struct PullRequestOpeningTests {
    private let reads = HeldReads()
    private let tasks: TasksModel
    private let router = HausRouter()
    private let opening = PullRequestOpening()
    private let pull = PullRequestKey(repository: "haus/haus", number: 524)

    init() {
        tasks = TasksModel(client: reads.client, scope: ServerScope(serverID: "srv_a"))
        router.open(.task(taskID: "task_1"))
    }

    @Test("A tap before the answer waits for the read already running")
    func waitsForTheRunningRead() async throws {
        let screen = Task.immediate { try await tasks.reloadDetail(taskID: "task_1") }
        let read = await reads.next()
        let tapped = tap()
        #expect(router.topRoute == .task(taskID: "task_1"))

        read.answer(AppModelFixtures.detailJSON("task_1", pulls: [524]))
        try await screen.value
        await tapped.value
        #expect(openedPull == 524)
        #expect(await reads.rest().isEmpty)
    }

    @Test("A screen that goes away does not take the answer from the tap")
    func outlivesTheScreensRead() async {
        let screen = Task.immediate { try await tasks.reloadDetail(taskID: "task_1") }
        let read = await reads.next()
        let tapped = tap()
        screen.cancel()

        read.answer(AppModelFixtures.detailJSON("task_1", pulls: [524]))
        await tapped.value
        #expect(openedPull == 524)
    }

    @Test("With no read running, the tap starts one")
    func startsARead() async {
        let tapped = tap()
        await reads.next().answer(AppModelFixtures.detailJSON("task_1", pulls: [524]))
        await tapped.value
        #expect(openedPull == 524)
    }

    @Test("After a failed read, the tap starts another")
    func startsAReadAfterAFailure() async {
        let screen = Task.immediate { try await tasks.reloadDetail(taskID: "task_1") }
        await reads.next().fail()
        await #expect(throws: (any Error).self) { try await screen.value }

        let tapped = tap()
        await reads.next().answer(AppModelFixtures.detailJSON("task_1", pulls: [524]))
        await tapped.value
        #expect(openedPull == 524)
        #expect(!opening.hasFailed)
    }

    @Test("A held answer that predates the pull request is read again")
    func rereadsAnOlderAnswer() async throws {
        tasks.landDetail(AppModelFixtures.detail("task_1"), for: try tasks.beginDetailRead(taskID: "task_1"))
        let tapped = tap()
        await reads.next().answer(AppModelFixtures.detailJSON("task_1", pulls: [524]))
        await tapped.value
        #expect(openedPull == 524)
    }

    @Test("A read that fails says so and stays on the Task, and the next tap can open the page")
    func saysWhenTheReadFails() async {
        let failing = tap()
        await reads.next().fail()
        await failing.value
        #expect(opening.hasFailed)
        #expect(router.topRoute == .task(taskID: "task_1"))

        opening.clearFailure()
        let tapped = tap()
        await reads.next().answer(AppModelFixtures.detailJSON("task_1", pulls: [524]))
        await tapped.value
        #expect(!opening.hasFailed)
        #expect(openedPull == 524)
    }

    @Test("A pull request the Task no longer carries says so")
    func saysWhenThePullRequestIsGone() async {
        let tapped = tap()
        await reads.next().answer(AppModelFixtures.detailJSON("task_1", pulls: [7]))
        await tapped.value
        #expect(opening.hasFailed)
        #expect(router.topRoute == .task(taskID: "task_1"))
    }

    @Test("Once the person has gone elsewhere, neither the page nor the failure follows", arguments: [true, false])
    func leavesThemWhereTheyWent(answers: Bool) async {
        let tapped = tap()
        let read = await reads.next()
        router.open(.task(taskID: "task_2"))

        if answers { read.answer(AppModelFixtures.detailJSON("task_1", pulls: [524])) } else { read.fail() }
        await tapped.value
        #expect(router.topRoute == .task(taskID: "task_2"))
        #expect(!opening.hasFailed)
    }

    @Test("Leaving the Task and coming back still counts as gone")
    func leavingAndReturningCounts() async {
        let tapped = tap()
        let read = await reads.next()
        router.pop()
        router.open(.task(taskID: "task_1"))

        read.answer(AppModelFixtures.detailJSON("task_1", pulls: [524]))
        await tapped.value
        #expect(router.topRoute == .task(taskID: "task_1"))
    }

    @Test("Folding while the tap waits does not lose it")
    func foldingKeepsTheTap() async {
        let tapped = tap()
        let read = await reads.next()
        router.layout = .split

        read.answer(AppModelFixtures.detailJSON("task_1", pulls: [524]))
        await tapped.value
        #expect(openedPull == 524)
    }

    @Test("Two quick taps open one page")
    func twoTapsOpenOnePage() async {
        let first = tap()
        let second = tap()
        await reads.next().answer(AppModelFixtures.detailJSON("task_1", pulls: [524]))
        await first.value
        await second.value
        #expect(router.path(router.selectedTab).count == 2)
        #expect(openedPull == 524)
        #expect(await reads.rest().isEmpty)
    }

    private func tap() -> Task<Void, Never> {
        Task.immediate { await opening.open(pull, taskID: "task_1", tasks: tasks, router: router) }
    }

    private var openedPull: Int? {
        guard case .pullRequest(let reading) = router.topRoute else { return nil }
        return reading.number
    }
}
