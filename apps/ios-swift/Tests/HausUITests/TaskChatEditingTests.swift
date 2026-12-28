import Foundation
import HausModels
import Testing
@testable import HausUI

struct TaskChatEditingTests {
    @Test func aTaskWithAChatTakesWritesAndAHistoryTaskDoesNot() {
        #expect(editing(chatID: "chat_task_1").canWrite)
        #expect(!editing(chatID: nil).canWrite)
    }

    @Test func theFollowItemSaysWhatItDoes() {
        #expect(editing(chatID: "chat").followTitle == "Follow task")
        #expect(editing(chatID: "chat", isFollowed: true).followTitle == "Stop following task")
    }

    @Test func aPullRequestIsNamedByItsNumberAndStatus() {
        #expect(pull(state: "open", checks: "failing").menuTitle == "Pull request #518 · Checks failed")
        #expect(pull(state: "draft").menuTitle == "Pull request #518 · Draft")
        #expect(pull(state: "merged", checks: "failing").menuTitle == "Pull request #518 · Merged")
        #expect(pull(state: "closed").menuTitle == "Pull request #518 · Closed")
    }

    private func pull(state: String, checks: String = "passing") -> PullRequestReading {
        PullRequestReading(number: 518, repository: "zknicker/haus", state: state, checks: checks, review: "none", url: "")
    }

    private func editing(chatID: String?, isFollowed: Bool = false) -> TaskChatEditing {
        TaskChatEditing(
            task: TaskRecord(
                id: "task_1", shortID: "k3mq7xta", title: "Rotate tokens", chatID: chatID, projectID: "p",
                serverID: "srv", version: 4, createdAt: .distantPast, updatedAt: .distantPast,
                createdBy: .user(userID: "u")
            ),
            isFollowed: isFollowed,
            rename: { _ in },
            setArchived: { _ in },
            setFollow: { _ in }
        )
    }
}
