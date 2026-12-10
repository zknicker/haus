import SwiftUI

/// Home header's "+" menu, as the desktop sidebar header's New menu holds
/// every create the sidebar offers: New Captain for someone who can add one,
/// and New project, then Archived projects.
struct HomeNewMenu: ToolbarContent {
    let actions: HomeCreateActions

    var body: some ToolbarContent {
        ToolbarItem(placement: .primaryAction) {
            HomeNewMenuGlyph(actions: actions)
        }
        .sharedBackgroundVisibility(.hidden)
    }
}

/// What Home's "+" menu creates or opens.
struct HomeCreateActions {
    let newCaptain: (() -> Void)?
    let newProject: () -> Void
    let openArchivedProjects: () -> Void
}

private struct HomeNewMenuGlyph: View {
    let actions: HomeCreateActions

    @ScaledMetric(relativeTo: .body) private var glyph = HausDensity.headerGlyph
    @ScaledMetric(relativeTo: .body) private var side = HausDensity.headerButton

    var body: some View {
        Menu {
            Section {
                if let newCaptain = actions.newCaptain {
                    Button("New Captain", systemImage: "person.crop.square", action: newCaptain)
                }
                Button("New project", systemImage: "number", action: actions.newProject)
            }
            Button("Archived projects", systemImage: "archivebox", action: actions.openArchivedProjects)
        } label: {
            Image(systemName: "plus")
                .font(.system(size: glyph, weight: .medium))
                .foregroundStyle(HausPlatformColor.ink)
                .frame(width: side, height: side)
                .frame(minWidth: HausDensity.hitTarget, minHeight: HausDensity.hitTarget)
                .contentShape(.rect)
        }
        .accessibilityLabel("New")
    }
}
