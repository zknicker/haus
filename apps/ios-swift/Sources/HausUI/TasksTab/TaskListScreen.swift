import HausModels
import SwiftUI

/// The Tasks tab: My tasks, All tasks, and Archived as filter chips, then the
/// Captain the list is narrowed to, over the Tasks grouped by activity, under the stock centered title with New task.
///
/// Blank while the list for the current view loads; an empty state only once
/// it has loaded and nothing matches.
public struct TaskListScreen: View {
    private let content: TaskListContent
    @Binding private var view: TaskListView
    private let captain: TaskCaptainFilter?
    private let onRemoveCaptain: () -> Void
    private let onOpenTask: (String) -> Void
    private let onNewTask: (() -> Void)?
    private let selectedTaskID: String?
    private let viewer: ViewerToolbarItem
    private let onRefresh: () async -> Void

    @Environment(\.isDenseList) private var isDense

    /// - Parameter selectedTaskID: the Task the content pane shows beside the list.
    public init(
        content: TaskListContent,
        view: Binding<TaskListView>,
        captain: TaskCaptainFilter? = nil,
        onRemoveCaptain: @escaping () -> Void = {},
        selectedTaskID: String? = nil,
        viewer: ViewerToolbarItem,
        onRefresh: @escaping () async -> Void,
        onOpenTask: @escaping (String) -> Void,
        onNewTask: (() -> Void)?
    ) {
        self.content = content
        _view = view
        self.captain = captain
        self.onRemoveCaptain = onRemoveCaptain
        self.selectedTaskID = selectedTaskID
        self.viewer = viewer
        self.onRefresh = onRefresh
        self.onOpenTask = onOpenTask
        self.onNewTask = onNewTask
    }

    public var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            ScrollView {
                VStack(alignment: .leading, spacing: 0) {
                    chips.padding(.top, isDense ? 4 : 8)
                    if let captain {
                        FilterChipRow {
                            FilterValueChip(field: "Captain", value: captain.name, onRemove: onRemoveCaptain)
                        }
                        .padding(.top, isDense ? 0 : 8)
                    }
                    list(now: context.date)
                }
                .padding(.bottom, 24)
            }
        }
        .refreshable { await onRefresh() }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(HausPlatformColor.canvas)
        .hausScreenTitle("Tasks")
        .toolbar {
            if let onNewTask {
                if isDense {
                    ColumnHeaderButton("New task", systemImage: "plus", action: onNewTask)
                } else {
                    ToolbarItem(placement: .primaryAction) {
                        Button("New task", systemImage: "plus", action: onNewTask)
                            .hausHeaderGlyph()
                    }
                }
            }
            viewer
        }
    }

    private var chips: some View {
        FilterChipRow {
            ForEach(TaskListView.allCases, id: \.self) { option in
                FilterChip(option.title, isSelected: view == option) { view = option }
            }
        }
    }

    @ViewBuilder
    private func list(now: Date) -> some View {
        if let tasks = content.tasks {
            let sections = TaskListSections.sections(tasks, view: view, captainID: captain?.captainID)
            if sections.isEmpty {
                ContentUnavailableView(
                    TaskListSections.emptyTitle(view),
                    systemImage: "checklist",
                    description: TaskListSections.emptyMessage(view).map { Text($0) }
                )
                .padding(.top, 80)
            } else {
                LazyVStack(alignment: .leading, spacing: 0) {
                    ForEach(sections) { section in
                        WorkListSection(section.title, count: section.tasks.count) {
                            ForEach(section.tasks) { row($0, now: now) }
                        }
                    }
                }
                .padding(.horizontal, isDense ? HausDensity.rowInset : 20)
            }
        }
    }

    private func row(_ task: TaskRecord, now: Date) -> some View {
        Button {
            onOpenTask(task.id)
        } label: {
            TaskListRow(task: task, content: content, now: now).hausRowPadding()
        }
        .buttonStyle(isDense ? .pressableRow(cornerRadius: HausDensity.radiusSmall) : .pressableRow)
        .rowPeek(RowPeek(
            target: .task(task.id),
            menu: { [] },
            open: { onOpenTask(task.id) },
            cornerRadius: isDense ? HausDensity.radiusSmall : HausDensity.selectionRadius
        ))
        .listSelection(task.id == selectedTaskID)
        .accessibilityIdentifier("tasks-row-\(task.shortID)")
    }
}
