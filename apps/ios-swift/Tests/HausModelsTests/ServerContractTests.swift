import Foundation
import XCTest
@testable import HausModels

final class ServerContractTests: XCTestCase {
    private let models: [String: any Decodable.Type] = [
        "agentActivityEventSchema": AgentActivityEvent.self,
        "agentActivityHistoryPageSchema": AgentActivityHistoryPage.self,
        "agentConversationStyleSchema": AgentConversationStyle.self,
        "agentDeliveryStateSchema": AgentDeliveryState.self,
        "agentExecutionJournalResultSchema": AgentExecutionJournalResult.self,
        "agentExecutionOutlinesSchema": AgentExecutionOutlines.self,
        "agentHomeSchema": AgentHome.self,
        "agentLifecycleEventSchema": AgentLifecycleEvent.self,
        "agentMachineSchema": AgentMachine.self,
        "agentSchema": AgentSummary.self,
        "agentThoughtEventSchema": AgentThoughtEvent.self,
        "agentTurnSchema": AgentTurn.self,
        "agentUpdatedEventSchema": AgentUpdatedEvent.self,
        "artifactDownloadResultSchema": SharedArtifactDownload.self,
        "artifactLibraryPageSchema": ArtifactLibraryPage.self,
        "artifactRecordResultSchema": ArtifactRecordResult.self,
        "artifactTextResultSchema": ArtifactTextResult.self,
        "artifactUpdatedEventSchema": ArtifactUpdatedEvent.self,
        "captainFoldersSchema": CaptainFolders.self,
        "chatEngagementEventSchema": ChatEngagementEvent.self,
        "chatEngagementsSchema": ChatEngagements.self,
        "chatLifecycleEventSchema": ChatLifecycleEvent.self,
        "chatMessagePageSchema": ChatMessagePage.self,
        "chatReadEventSchema": ChatReadEvent.self,
        "chatReadReceiptSchema": ChatReadReceipt.self,
        "chatSchema": ChatSummary.self,
        "claimChangedEventSchema": ClaimChangedEvent.self,
        "computerUpdatedEventSchema": ComputerUpdatedEvent.self,
        "decisionChangedEventSchema": DecisionChangedEvent.self,
        "mentionOptionsSchema": MentionOptions.self,
        "messageCreatedEventSchema": MessageCreatedEvent.self,
        "messageReactionUpdatedEventSchema": MessageReactionUpdatedEvent.self,
        "modelConnectionsReadSchema": ModelConnectionsRead.self,
        "modelConnectionsUpdatedEventSchema": ModelConnectionsUpdatedEvent.self,
        "openDecisionSchema": OpenDecision.self,
        "projectSchema": Project.self,
        "projectUpdatedEventSchema": ProjectUpdatedEvent.self,
        "reminderFireSchema": ReminderFire.self,
        "reminderSchema": Reminder.self,
        "repoBranchesSchema": RepoBranches.self,
        "repoListSchema": RepoList.self,
        "serverMemberDirectorySchema": MemberList.self,
        "serverUpdatedEventSchema": ServerUpdatedEvent.self,
        "taskCheckoutsChangedEventSchema": TaskCheckoutsChangedEvent.self,
        "taskCheckoutsViewSchema": TaskCheckouts.self,
        "taskDetailSchema": TaskDetail.self,
        "taskFollowReceiptSchema": TaskFollowReceipt.self,
        "taskFollowUpdatedEventSchema": TaskFollowUpdatedEvent.self,
        "taskListSchema": [TaskRecord].self,
        "taskSchema": TaskRecord.self,
        "taskUpdatedEventSchema": TaskChangedEvent.self,
        "triggerFireSchema": TriggerFire.self,
        "triggerSchema": Trigger.self,
        "unreadChatCountSchema": UnreadChatCount.self,
    ]

    func testEveryModelDecodesItsServerSample() throws {
        let file = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appending(path: "contracts.json")
        let samples = try XCTUnwrap(JSONSerialization.jsonObject(with: Data(contentsOf: file)) as? [String: Any])

        XCTAssertEqual(Set(samples.keys), Set(models.keys))
        for (schema, model) in models.sorted(by: { $0.key < $1.key }) {
            let sample = try JSONSerialization.data(withJSONObject: XCTUnwrap(samples[schema]))
            XCTAssertNoThrow(try HausJSON.decoder().decode(model, from: sample), schema)
        }
    }
}
