import HausModels
import SwiftUI

/// The Task beside its conversation (specs/ios-app.md, Task mode): a 48 pt
/// band with whoever started it, its activity and Close, then its title, then
/// a flat Activity | Files strip. It has no composer; the conversation's
/// composer steers it. Its controls stay in the pane, since the detail
/// column's one bar belongs to both panes.
public struct TaskPaneView: View {
    private let pane: TaskPanePresentation
    private let actions: TaskPaneActions

    @State private var section = TaskPaneSection.activity
    @State private var files: [DriveFilePresentation]?
    @Environment(\.taskPaneEdge) private var edge
    @ScaledMetric(relativeTo: .subheadline) private var band = HausDensity.headerBand

    public init(pane: TaskPanePresentation, actions: TaskPaneActions) {
        self.pane = pane
        self.actions = actions
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            header
            ScrollView {
                Group {
                    switch section {
                    case .activity: TaskPaneActivity(agent: pane.agent, steers: pane.steers)
                    case .files: TaskPaneFiles(files: pane.agent.files(files), open: actions.openFile)
                    }
                }
                .padding(.horizontal, HausDensity.listInset)
                .padding(.vertical, 12)
            }
            .scrollBounceBehavior(.basedOnSize)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
        .background(HausPlatformColor.canvas)
        .overlay(alignment: edge == .top ? .top : .leading) {
            Rectangle()
                .fill(HausPlatformColor.separator)
                .frame(width: edge == .top ? nil : 0.5, height: edge == .top ? 0.5 : nil)
                .ignoresSafeArea()
        }
        .task(id: pane.agent) {
            guard let agentID = pane.agent.id else { return }
            files = await actions.loadFiles(agentID)
        }
        .carriesAcrossPoses($section, as: "taskPaneSection")
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Task \(pane.header.title)")
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                if let starter = pane.starter {
                    TaskPaneStarter(starter: starter)
                }
                TaskPaneStatus(disc: pane.header.disc)
                Spacer(minLength: 8)
                Button("Close Task", systemImage: "xmark", action: actions.close)
                    .labelStyle(.iconOnly)
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .frame(width: HausDensity.hitTarget, height: HausDensity.hitTarget)
                    .contentShape(.rect)
                    .buttonStyle(.plain)
                    .padding(.trailing, -8)
            }
            .padding(.horizontal, HausDensity.listInset)
            .frame(minHeight: band)
            Text(pane.header.title)
                .hausFont(.denseTaskTitle)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(2)
                .accessibilityAddTraits(.isHeader)
                .padding(.horizontal, HausDensity.listInset)
                .padding(.top, 4)
            TaskPaneTabStrip(section: $section)
                .padding(.top, 10)
        }
    }
}

private struct TaskPaneStarter: View {
    let starter: MessageAuthorPresentation

    @ScaledMetric(relativeTo: .subheadline) private var side = HausDensity.headerAvatar

    var body: some View {
        HStack(spacing: 7) {
            if starter.kind == .captain {
                CaptainAvatarMark(name: starter.name, url: starter.avatarURL, side: side)
            } else {
                AvatarView(name: starter.name, url: starter.avatarURL, size: side)
            }
            Text(starter.name)
                .hausFont(.denseCardTitle)
                .foregroundStyle(HausPlatformColor.ink)
                .lineLimit(1)
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("Started by \(starter.name)")
    }
}

/// The Task's activity as the desktop App's soft chip says it: accent while
/// it works, caution when it needs you, critical after a failure, neutral
/// otherwise.
private struct TaskPaneStatus: View {
    let disc: TaskDiscState

    @ScaledMetric(relativeTo: .caption) private var height = HausDensity.statusBadge

    var body: some View {
        Text(disc.label)
            .hausFont(.denseBadge)
            .foregroundStyle(ink ?? HausPlatformColor.mutedInk)
            .lineLimit(1)
            .padding(.horizontal, 8)
            .frame(height: height)
            .background(ink.map { $0.opacity(0.14) } ?? HausPlatformColor.fill, in: .capsule)
    }

    private var ink: Color? {
        switch disc {
        case .active(.working?): HausPlatformColor.accentInk
        case .active(.needsYou?): HausPlatformColor.caution
        case .active(.failed?): HausPlatformColor.critical
        default: nil
        }
    }
}
