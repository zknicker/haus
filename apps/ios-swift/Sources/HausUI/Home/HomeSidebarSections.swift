import SwiftUI

/// Home's sections at every width, section for section the desktop sidebar
/// (`apps/website/src/features/capy-shell/capy-sidebar.tsx`): Captains,
/// Projects with `#all` first, then Tasks and People when they hold
/// anything. Each label folds what it heads; each row carries the sidebar's
/// unread dot and selection fill, and its long press peeks the chat it opens.
struct HomeSidebarSections: View {
    let captainMenu: CaptainMenuContext
    let sidebar: HomeSidebarPresentation?
    let selected: HomeRowTarget?
    @Binding var collapsed: Set<HomeSection>
    let now: Date
    let actions: HomeSectionActions

    var body: some View {
        CaptainSections(
            menu: captainMenu,
            selectedID: selectedCaptainID,
            isCollapsed: folded(.captains),
            onNewCaptain: actions.newCaptain
        )
        if let sidebar {
            HomeSectionLabel("Projects", isCollapsed: folded(.projects)) {
                if let newProject = actions.newProject {
                    Button("New project", systemImage: "plus", action: newProject)
                }
                if let openArchived = actions.openArchivedProjects {
                    Button("Archived projects", systemImage: "archivebox", action: openArchived)
                }
            }
            .hausSectionLabelRow()
            if !collapsed.contains(.projects) {
                ForEach(sidebar.projects) { project in
                    rowButton(.chat(project.chatID), markRead: project.isUnread ? project.chatID : nil) {
                        ProjectRow(row: project, now: now)
                    }
                }
            }
            if !sidebar.tasks.isEmpty {
                HomeSectionLabel("Tasks", isCollapsed: folded(.tasks)).hausSectionLabelRow()
                if !collapsed.contains(.tasks) {
                    ForEach(sidebar.tasks) { task in
                        rowButton(task.target, markRead: task.markReadChatID) { HomeRow(row: task, now: now) }
                    }
                }
            }
            if !sidebar.people.isEmpty {
                HomeSectionLabel("People", isCollapsed: folded(.people)).hausSectionLabelRow()
                if !collapsed.contains(.people) {
                    ForEach(sidebar.people) { person in
                        rowButton(.chat(person.chatID), markRead: person.isUnread ? person.chatID : nil) {
                            PersonRow(row: person)
                        }
                    }
                }
            }
        }
    }

    private var selectedCaptainID: String? {
        if case .captain(let id)? = selected { id } else { nil }
    }

    private func folded(_ section: HomeSection) -> Binding<Bool> {
        Binding(
            get: { collapsed.contains(section) },
            set: { isFolded in
                if isFolded { collapsed.insert(section) } else { collapsed.remove(section) }
            }
        )
    }

    private func rowButton<Label: View>(
        _ target: HomeRowTarget,
        markRead chatID: String?,
        @ViewBuilder label: () -> Label
    ) -> some View {
        Button { actions.open(target) } label: { label().hausRowPadding() }
            .buttonStyle(.plain)
            .hausSelectableRow(selected == target)
            .swipeActions(edge: .trailing) {
                if let chatID {
                    Button("Mark Read", systemImage: "envelope.open") { actions.markRead(chatID) }
                        .tint(HausPlatformColor.accent)
                }
            }
            .rowPeek(RowPeek(
                target: target,
                menu: {
                    guard let chatID else { return [] }
                    return [[.action("Mark Read", systemImage: "envelope.open") { actions.markRead(chatID) }]]
                },
                open: { actions.open(target) }
            ))
    }
}

/// A Home section whose label folds it.
enum HomeSection: Hashable {
    case captains
    case projects
    case tasks
    case people
}

/// What Home's section rows and labels do.
struct HomeSectionActions {
    let open: (HomeRowTarget) -> Void
    let markRead: (String) -> Void
    let newCaptain: (() -> Void)?
    let newProject: (() -> Void)?
    let openArchivedProjects: (() -> Void)?
}
