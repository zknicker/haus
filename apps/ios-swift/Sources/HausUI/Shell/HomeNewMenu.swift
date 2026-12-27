import SwiftUI

/// Home header's "+" menu, as the desktop sidebar header's New menu holds
/// every create the sidebar offers: New Captain for someone who can add one,
/// New channel and New project, then Archived channels.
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
    let newChannel: () -> Void
    let newProject: () -> Void
    let openArchivedChannels: () -> Void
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
                Button("New channel", systemImage: "number", action: actions.newChannel)
                Button("New project", systemImage: "folder", action: actions.newProject)
            }
            Button("Archived channels", systemImage: "archivebox", action: actions.openArchivedChannels)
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
