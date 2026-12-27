import Foundation
import HausModels
import Testing
@testable import HausUI

struct ListRailsTests {
    private let now = Date(timeIntervalSince1970: 1_800_000_000)
    private let piper = CaptainIdentity(id: "agent_piper", name: "Piper", avatarURL: nil)
    private let juniper = CaptainIdentity(id: "agent_juniper", name: "Juniper", avatarURL: nil)
    private let zero = CaptainIdentity(id: "agent_zero", name: "Zero", avatarURL: nil)

    @Test func conversationsListEveryCaptainThenTheChannelsWithUnreadDotsAndTheSelection() {
        let captains = [
            CaptainTilePresentation(captain: piper, isWorking: true, isUnread: true, isResting: false),
            CaptainTilePresentation(captain: juniper, isWorking: false, isUnread: false, isResting: false),
            CaptainTilePresentation(captain: zero, isWorking: false, isUnread: false, isResting: true),
        ]
        let channels = [channelRow("chat_ops"), channelRow("chat_finance", isUnread: true)]

        let groups = ListRails.conversations(captains: captains, channels: channels, selected: .chat("chat_finance"))

        #expect(groups.count == 2)
        #expect(groups[0].map(\.target) == [.captain(piper.id), .captain(juniper.id), .captain(zero.id)])
        #expect(groups[0].map(\.label) == ["Piper", "Juniper", "Zero"])
        #expect(groups[0][0].mark == .captain(piper, isWorking: true))
        #expect(groups[0].map(\.isUnread) == [true, false, false])
        #expect(groups[1].map(\.target) == [.chat("chat_ops"), .chat("chat_finance")])
        #expect(groups[1].map(\.label) == ["#ops", "#finance"])
        #expect(groups[1].map(\.isUnread) == [false, true])
        #expect(groups[1].allSatisfy { $0.mark == .icon(.channel) })
        #expect(groups.joined().filter(\.isSelected).map(\.target) == [.chat("chat_finance")])
    }

    @Test func conversationsMarkTheCaptainWhoseDMTheDetailShows() {
        let captains = [CaptainTilePresentation(captain: piper, isWorking: false, isUnread: false, isResting: false)]

        let shown = ListRails.conversations(captains: captains, channels: [], selected: .captain(piper.id))
        let elsewhere = ListRails.conversations(captains: captains, channels: [], selected: nil)

        #expect(shown[0].map(\.isSelected) == [true])
        #expect(elsewhere.joined().allSatisfy { !$0.isSelected })
    }

    @Test func tasksKeepTheCaptainsWithADotOnEachOwnerOfAnOpenTask() {
        let captains = [
            CaptainTilePresentation(captain: piper, isWorking: false, isUnread: false, isResting: false),
            CaptainTilePresentation(captain: juniper, isWorking: false, isUnread: false, isResting: false),
            CaptainTilePresentation(captain: zero, isWorking: false, isUnread: false, isResting: false),
        ]
        let content = TaskListContent(
            tasks: [
                task("idle", captainID: piper.id, projectID: "prj_ops"),
                task("working", activity: .working, captainID: juniper.id, projectID: "prj_product"),
                task("also-idle", captainID: juniper.id, projectID: "prj_product"),
                task("done", archivedAt: now, captainID: zero.id, projectID: "prj_quiet"),
            ]
        )

        let groups = ListRails.tasks(captains: captains, content: content, view: .all, selected: nil)

        #expect(groups.count == 1)
        #expect(groups[0].map(\.target) == [.captain(piper.id), .captain(juniper.id), .captain(zero.id)])
        #expect(groups[0].map(\.activity) == [.open, .working, nil])
    }

    @Test func tasksDrawNoActivityUntilTheListLoads() {
        let captains = [CaptainTilePresentation(captain: piper, isWorking: false, isUnread: false, isResting: false)]
        let content = TaskListContent(tasks: nil)

        let groups = ListRails.tasks(captains: captains, content: content, view: .mine, selected: nil)

        #expect(groups.joined().allSatisfy { $0.activity == nil })
    }

    private func channelRow(_ chatID: String, isUnread: Bool = false) -> HomeRowPresentation {
        .channel(
            chatID: chatID,
            name: String(chatID.dropFirst("chat_".count)),
            lastActivityAt: now,
            isUnread: isUnread
        )
    }

    private func task(
        _ id: String,
        activity: TaskActivity = .idle,
        archivedAt: Date? = nil,
        captainID: String,
        projectID: String
    ) -> TaskRecord {
        TaskRecord(
            id: id,
            shortID: "k3mq7xta",
            title: id,
            activity: activity,
            archivedAt: archivedAt,
            captainID: captainID,
            computerID: "cmp_1",
            model: "gpt-5",
            projectID: projectID,
            serverID: "srv",
            version: 1,
            createdAt: now,
            updatedAt: now,
            createdBy: .user(userID: "user_me")
        )
    }
}
