import HausModels
import Testing
@testable import HausUI

/// What a Captain's long press offers under the peek of its chat.
@MainActor
struct CaptainMenuItemsTests {
    private let blippy = CaptainTilePresentation(
        captain: CaptainIdentity(id: "agent-blippy", name: "Blippy", avatarURL: nil),
        isWorking: true,
        isUnread: false,
        isResting: false
    )

    private func context(folders: [CaptainFolderPresentation] = []) -> CaptainMenuContext {
        CaptainMenuContext(
            actions: CaptainTileActions(
                open: { _ in },
                openAutomations: { _ in },
                organization: CaptainOrganizationActions(
                    move: { _, _ in }, createFolder: { _, _ in },
                    renameFolder: { _, _ in }, deleteFolder: { _ in }
                )
            ),
            captains: HomeCaptainsPresentation(serverID: "s", loose: [blippy], folders: folders),
            prompt: { _ in }
        )
    }

    private func titles(_ groups: [[RowMenuItem]]) -> [[String]] {
        groups.map { $0.map(\.title) }
    }

    @Test func aRowOffersMoveToFolderThenItsPlacesThenStopLastInRed() {
        let groups = CaptainMenuItems.groups(
            for: blippy,
            context: context(),
            actions: .init(openProfile: {}, stopPhase: .available, stop: {})
        )

        #expect(titles(groups) == [["Move to folder"], ["Profile", "Automations"], ["Stop"]])
        #expect(groups.last?.last?.isDestructive == true)
    }

    @Test func moveToFolderTicksTheCurrentFolder() {
        let folder = CaptainFolderPresentation(id: "f1", name: "Ops", captains: [blippy])
        let groups = CaptainMenuItems.groups(
            for: blippy,
            context: context(folders: [folder]),
            actions: .init(openProfile: nil, stopPhase: nil, stop: {})
        )

        #expect(titles(groups) == [["Move to folder"], ["Automations"], []])
        guard case .submenu(let folderGroups) = groups[0][0].kind else {
            Issue.record("Move to folder is not a submenu")
            return
        }
        #expect(titles(folderGroups) == [["Ops"], ["New folder…", "Remove from folder"]])
        #expect(folderGroups[0][0].isChecked)
    }
}
