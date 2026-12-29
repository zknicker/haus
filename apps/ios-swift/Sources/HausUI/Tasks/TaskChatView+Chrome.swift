import HausModels
import SwiftUI

/// The Task chat's header: the activity disc and the title over its
/// activity, and the `…` menu. The identity is centered with custom chrome.
/// Under stock bars it leads the column in the screen's own top bar, as a
/// Chat's does, so it slides with the screen on a push or pop instead of
/// staying in the system bar until the transition ends.
extension TaskChatView {
    func chrome(_ content: some View) -> some View {
        titled(content)
            .navigationTitle(shellChrome == .stock ? "" : header?.title ?? "")
            .hausInlineNavigationTitle()
            .toolbar { taskToolbar }
            .alert("Rename task", isPresented: $isRenamePresented) {
                TextField("Title", text: $renameDraft)
                Button("Cancel", role: .cancel) {}
                Button("Rename") { rename() }
            }
            .alert("Couldn’t change the Task", isPresented: editFailurePresented) {
                Button("OK", role: .cancel) { editFailure = nil }
            } message: {
                Text(editFailure ?? "")
            }
            .sheet(isPresented: $isDetailsPresented) {
                if let details {
                    TaskChatDetailsSheet(details: details) {
                        isDetailsPresented = false
                        onOpenOrigin()
                    }
                }
            }
    }

    @ViewBuilder
    private func titled(_ content: some View) -> some View {
        if shellChrome == .stock {
            content.chromeBar(edge: .top, spacing: 0) {
                if let header {
                    TaskChatTitleBar(header: header, outage: showsOutage ? ConnectionOutage.title : nil, onOpenPullRequest: onOpenPullRequest)
                }
            }
        } else {
            content
        }
    }

    @ToolbarContentBuilder
    var taskToolbar: some ToolbarContent {
        if shellChrome == .custom {
            ToolbarItem(placement: .principal) {
                if let header {
                    TaskToolbarTitle(header: header, outage: showsOutage ? ConnectionOutage.title : nil, onOpenPullRequest: onOpenPullRequest)
                }
            }
        }
        if editing != nil || details != nil || startedBy?.origin != nil {
            ToolbarItem(placement: .primaryAction) {
                TaskChatMenu(
                    editing: editing,
                    originLabel: startedBy?.origin == nil ? nil : startedBy?.place,
                    onOpenOrigin: onOpenOrigin,
                    onOpenPullRequest: onOpenPullRequest,
                    onShowDetails: details == nil ? nil : { isDetailsPresented = true },
                    onRename: {
                        renameDraft = editing?.task.title ?? ""
                        isRenamePresented = true
                    },
                    run: runEdit
                )
            }
        }
    }

    var editFailurePresented: Binding<Bool> {
        Binding(get: { editFailure != nil }, set: { if !$0 { editFailure = nil } })
    }

    func rename() {
        guard let editing else { return }
        let title = renameDraft.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !title.isEmpty, title != editing.task.title else { return }
        runEdit { try await editing.rename(title) }
    }

    func runEdit(_ write: @escaping () async throws -> Void) {
        Task {
            do {
                try await write()
            } catch {
                editFailure = error.localizedDescription
            }
        }
    }
}

/// The identity leading the column under stock bars, in the row a Chat's
/// identity takes (`ChatScreenHeader`).
struct TaskChatTitleBar: View {
    let header: TaskChatHeaderPresentation
    let outage: String?
    let onOpenPullRequest: (PullRequestReading) -> Void

    @Environment(\.isDenseDetail) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var denseBand = HausDensity.headerBand

    var body: some View {
        TaskChatTitle(header: header, outage: outage, onOpenPullRequest: onOpenPullRequest, alignment: .leading)
            .padding(.horizontal, isDense ? HausDensity.listInset : 20)
            .frame(maxWidth: .infinity, minHeight: isDense ? denseBand : HausChrome.headerHeight, alignment: .leading)
            .dynamicTypeSize(...DynamicTypeSize.xxxLarge)
    }
}

/// The identity in the system bar, which measures an item once and keeps that
/// width through a rotation, so a new size class mounts it afresh.
struct TaskToolbarTitle: View {
    let header: TaskChatHeaderPresentation
    let outage: String?
    let onOpenPullRequest: (PullRequestReading) -> Void

    #if os(iOS)
    @Environment(\.verticalSizeClass) private var verticalSizeClass
    #endif

    var body: some View {
        #if os(iOS)
        TaskChatTitle(header: header, outage: outage, onOpenPullRequest: onOpenPullRequest)
            // The bar takes no touch outside the item, so the item is as tall as the target.
            .frame(minHeight: 44)
            .id(verticalSizeClass)
        #else
        TaskChatTitle(header: header, outage: outage, onOpenPullRequest: onOpenPullRequest)
        #endif
    }
}
