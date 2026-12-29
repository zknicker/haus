import HausModels
import SwiftUI

#if canImport(UIKit)
import UIKit
#endif

/// The Task chat's `…` menu, as the web App's Task menu: rename, copy its
/// reference, follow, open a pull request, archive or restore, and the jump to where it started.
/// Each pick hands its write to `run`, which reports a refusal. With custom
/// chrome it wears the two-line glyph of a Chat's header menu, and the bar
/// draws its circle, as it does the back button's; a `GlassChromeMenu` there
/// came out a 49 × 44 pt ellipse. Under stock bars it is the system `…` item.
struct TaskChatMenu: View {
    let editing: TaskChatEditing?
    /// Where the Task started, such as "#product", or nil when it is not known.
    let originLabel: String?
    let onOpenOrigin: () -> Void
    let onOpenPullRequest: (PullRequestReading) -> Void
    let onShowDetails: (() -> Void)?
    let onRename: () -> Void
    let run: (@escaping () async throws -> Void) -> Void

    @Environment(\.shellChrome) private var shellChrome

    var body: some View {
        switch shellChrome {
        case .custom:
            Menu { items } label: { SidebarMenuGlyph() }
                .hausHeaderGlyph()
                .accessibilityLabel("Task options")
        case .stock:
            Menu("Task options", systemImage: "ellipsis") { items }
                .hausHeaderGlyph()
        }
    }

    private var items: TaskChatMenuItems {
        TaskChatMenuItems(
            editing: editing,
            originLabel: originLabel,
            onOpenOrigin: onOpenOrigin,
            onOpenPullRequest: onOpenPullRequest,
            onShowDetails: onShowDetails,
            onRename: onRename,
            run: run
        )
    }
}

private struct TaskChatMenuItems: View {
    let editing: TaskChatEditing?
    let originLabel: String?
    let onOpenOrigin: () -> Void
    let onOpenPullRequest: (PullRequestReading) -> Void
    let onShowDetails: (() -> Void)?
    let onRename: () -> Void
    let run: (@escaping () async throws -> Void) -> Void

    var body: some View {
        Group {
            if let onShowDetails {
                Section {
                    Button("Details", systemImage: "info.circle", action: onShowDetails)
                }
            }
            if let editing {
                Section {
                    if editing.canWrite {
                        Button("Rename", systemImage: "pencil", action: onRename)
                    }
                    Button("Copy reference", systemImage: "link") { copy(editing.task) }
                    if editing.canWrite {
                        Button(
                            editing.followTitle,
                            systemImage: editing.isFollowed ? "bell.slash" : "bell"
                        ) {
                            run { try await editing.setFollow(!editing.isFollowed) }
                        }
                    }
                    ForEach(editing.pullRequests) { pull in
                        Button { onOpenPullRequest(pull) } label: {
                            Label { Text(pull.menuTitle) } icon: { Image.menuIcon(.pullRequest) }
                        }
                    }
                }
                if editing.canWrite {
                    Section {
                        Button(
                            editing.task.isArchived ? "Restore" : "Archive",
                            systemImage: editing.task.isArchived ? "arrow.uturn.backward" : "archivebox"
                        ) {
                            run { try await editing.setArchived(!editing.task.isArchived) }
                        }
                    }
                }
            }
            if let originLabel {
                Section {
                    Button("Open \(originLabel)", systemImage: "arrow.turn.left.up", action: onOpenOrigin)
                }
            }
        }
    }

    private func copy(_ task: TaskRecord) {
        #if canImport(UIKit)
        UIPasteboard.general.string = TaskReference.markdown(task)
        #endif
    }
}
