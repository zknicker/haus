import Foundation
import HausModels
import Testing
@testable import HausUI

struct TaskDetailsPresentationTests {
    @Test func setupListsEveryRepoWithItsBranchThenTheMachineAndModel() {
        let details = TaskDetailsPresentation(
            startedBy: nil,
            status: "Idle",
            checkouts: [
                TaskCheckout(branch: "haus/inbox-shortcuts", repo: "zknicker/haus"),
                TaskCheckout(branch: nil, repo: "zknicker/haus-docs"),
            ],
            machine: "Mac mini",
            model: "GPT-5.6 Sol"
        )

        #expect(details.setup.map { [$0.label, $0.value] } == [
            ["Repo", "zknicker/haus"],
            ["Branch", "haus/inbox-shortcuts"],
            ["Repo", "zknicker/haus-docs"],
            ["Machine", "Mac mini"],
            ["Model", "GPT-5.6 Sol"],
        ])
        #expect(TaskDetailsPresentation(startedBy: nil, status: "Idle", machine: nil, model: nil).setup.isEmpty)
    }

    @Test func aTaskReadsFromAPlaceOrStartedByAPersonOrTask() {
        let origin = TaskOrigin(chatID: "c1", messageID: "m1")
        let message = TaskStartedByPresentation(person: "Zach", avatarURL: nil, place: "#product", origin: origin)
        let parent = TaskStartedByPresentation(person: "Ship it", avatarURL: nil, place: nil, origin: nil, opens: true)
        let creator = TaskStartedByPresentation(person: "Zach", avatarURL: nil, place: nil, origin: nil)

        #expect(message.label == "From")
        #expect(message.opens)
        #expect(parent.label == "Started by")
        #expect(parent.opens)
        #expect(creator.label == "Started by")
        #expect(!creator.opens)
    }
}
