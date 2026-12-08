import HausModels
import SwiftUI

/// The Task beside its conversation (specs/ios-app.md, Task mode): a 48 pt
/// band with Close, then its title and Details, then a flat Activity | Files
/// strip. It has no composer; the conversation's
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
            HausRule(axis: edge == .top ? .horizontal : .vertical)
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
            HStack(alignment: .top, spacing: 8) {
                Text(pane.header.title)
                    .hausFont(.denseTaskTitle)
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(2)
                    .accessibilityAddTraits(.isHeader)
                    .padding(.top, 12)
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
            .frame(minHeight: band, alignment: .top)
            TaskDetailsSection(details: pane.details, onOpenOrigin: actions.openOrigin)
                .padding(.horizontal, HausDensity.listInset)
            TaskPaneTabStrip(section: $section)
                .padding(.top, 10)
        }
    }
}
