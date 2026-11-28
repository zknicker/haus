import SwiftUI

/// Home's list column at regular width, section for section the desktop
/// sidebar (`apps/website/src/features/capy-shell/capy-sidebar.tsx`): the
/// Captains' avatar grid under a Captains label with New Captain, Projects
/// with `#all` first and New project, then Tasks and People when they hold
/// anything. Each row carries the sidebar's unread dot and selection fill.
struct HomeSidebarSections: View {
    let tiles: [CaptainTilePresentation]
    let sidebar: HomeSidebarPresentation
    let selected: HomeRowTarget?
    let tileActions: CaptainTileActions
    let now: Date
    let onOpen: (HomeRowTarget) -> Void
    let onMarkRead: (String) -> Void
    let onNewCaptain: (() -> Void)?
    let onNewProject: (() -> Void)?

    var body: some View {
        SidebarSectionLabel(title: "Captains", actionTitle: "New Captain", action: onNewCaptain)
            .hausSectionLabelRow(isFirst: true)
        if !tiles.isEmpty {
            CaptainAvatarGrid(tiles: tiles, selectedID: selectedCaptainID, actions: tileActions)
                .hausPlainRow(margin: HausDensity.rowInset)
        }
        SidebarSectionLabel(title: "Projects", actionTitle: "New project", action: onNewProject)
            .hausSectionLabelRow()
        ForEach(sidebar.projects) { project in
            rowButton(.chat(project.chatID), markRead: project.isUnread ? project.chatID : nil) {
                ProjectRow(row: project, now: now)
            }
        }
        if !sidebar.tasks.isEmpty {
            SectionCountLabel("Tasks").hausSectionLabelRow()
            ForEach(sidebar.tasks) { task in
                rowButton(task.target, markRead: task.markReadChatID) { HomeRow(row: task, now: now) }
            }
        }
        if !sidebar.people.isEmpty {
            SectionCountLabel("People").hausSectionLabelRow()
            ForEach(sidebar.people) { person in
                rowButton(.chat(person.chatID), markRead: person.isUnread ? person.chatID : nil) {
                    PersonRow(row: person)
                }
            }
        }
    }

    private var selectedCaptainID: String? {
        if case .captain(let id)? = selected { id } else { nil }
    }

    private func rowButton<Label: View>(
        _ target: HomeRowTarget,
        markRead chatID: String?,
        @ViewBuilder label: () -> Label
    ) -> some View {
        Button { onOpen(target) } label: { label().hausRowPadding() }
            .buttonStyle(.plain)
            .hausSelectableRow(selected == target)
            .swipeActions(edge: .trailing) {
                if let chatID {
                    Button("Mark Read", systemImage: "envelope.open") { onMarkRead(chatID) }
                        .tint(HausPlatformColor.accent)
                }
            }
            .contextMenu {
                if let chatID {
                    Button("Mark Read", systemImage: "envelope.open") { onMarkRead(chatID) }
                }
            }
    }
}
