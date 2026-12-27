import SwiftUI

/// The archived Projects under the active ones, each with Restore for someone
/// who may.
struct ArchivedProjectsSection: View {
    let projects: [SettingsProject]
    let restore: (@MainActor (_ projectID: String) async throws -> Void)?

    @State private var restoringIDs: Set<String> = []
    @State private var failure: String?

    @ScaledMetric(relativeTo: .body) private var markSide: CGFloat = 24

    var body: some View {
        if !projects.isEmpty {
            SettingsSection("Archived") {
                SettingsListGroup {
                    ForEach(projects) { project in
                        row(project)
                    }
                    if let failure { AutomationNote(failure) }
                }
            }
        }
    }

    private func row(_ project: SettingsProject) -> some View {
        HStack(spacing: SettingsCardMetrics.iconGap) {
            ProjectIconBox(appearance: project.appearance, size: markSide)
            Text(project.name)
                .font(.body)
                .foregroundStyle(HausPlatformColor.ink)
                .frame(maxWidth: .infinity, alignment: .leading)
            if let restore {
                Button("Restore") { Task { await run(restore, project) } }
                    .buttonStyle(.bordered)
                    .controlSize(.small)
                    .disabled(restoringIDs.contains(project.id))
                    .accessibilityLabel("Restore \(project.name)")
            }
        }
        .padding(.vertical, 10)
        .frame(minHeight: SettingsCardMetrics.rowHeight)
        .padding(.leading, SettingsCardMetrics.leadingInset)
        .padding(.trailing, SettingsCardMetrics.trailingInset)
        .overlay(alignment: .bottom) {
            if project.id != projects.last?.id { SettingsSeparator() }
        }
    }

    private func run(_ restore: @MainActor (_ projectID: String) async throws -> Void, _ project: SettingsProject) async {
        guard restoringIDs.insert(project.id).inserted else { return }
        defer { restoringIDs.remove(project.id) }
        do {
            try await restore(project.id)
            failure = nil
        } catch {
            failure = error.localizedDescription
        }
    }
}
