import SwiftUI

/// The Activity tab, after the desktop Activity page: the Captains working
/// now on top, each with the step it is on, then every Captain's settled
/// turns by day, newest first, a page at a time. Blank until the first page
/// lands; "No activity" only once it has landed empty.
public struct ActivityTabView: View {
    private let log: ActivityLogPresentation
    private let onOpen: (HomeRowTarget) -> Void
    private let onRefresh: () async -> Void
    private let onLoadOlder: () async -> Void

    public init(
        log: ActivityLogPresentation,
        onOpen: @escaping (HomeRowTarget) -> Void,
        onRefresh: @escaping () async -> Void,
        onLoadOlder: @escaping () async -> Void
    ) {
        self.log = log
        self.onOpen = onOpen
        self.onRefresh = onRefresh
        self.onLoadOlder = onLoadOlder
    }

    public var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            list(now: context.date)
        }
        .scrollContentBackground(.hidden)
        .background(HausPlatformColor.canvas)
        .refreshable { await onRefresh() }
        .hausScreenTitle("Activity")
    }

    private func list(now: Date) -> some View {
        List {
            if !log.workingNow.isEmpty {
                SectionCountLabel("Working now").hausSectionLabelRow(isFirst: true)
                ForEach(log.workingNow) { entry in
                    rowButton(.captain(entry.captain.id)) { ActivityNowRow(entry: entry) }
                }
            }
            if let days = log.days {
                if days.isEmpty {
                    note("No activity")
                }
                ForEach(days) { day in
                    SectionCountLabel(TranscriptDayLabel.title(for: day.start, now: now))
                        .hausSectionLabelRow(isFirst: day.id == days.first?.id && log.workingNow.isEmpty)
                    ForEach(day.turns) { turn in
                        rowButton(turn.target) { ActivityTurnRow(turn: turn) }
                    }
                }
                if log.hasOlder {
                    olderButton
                }
            } else if log.failed {
                note("Activity is unavailable right now.")
            }
        }
        .listStyle(.plain)
        .reportsChromeScroll()
        .environment(\.defaultMinListRowHeight, 0)
        .animation(.default, value: log)
    }

    private func rowButton<Label: View>(_ target: HomeRowTarget, @ViewBuilder label: () -> Label) -> some View {
        Button { onOpen(target) } label: { label().hausRowPadding() }
            .buttonStyle(.plain)
            .hausSelectableRow(false)
    }

    private var olderButton: some View {
        Button {
            Task { await onLoadOlder() }
        } label: {
            Text(log.isLoadingOlder ? "Loading…" : "Load older activity")
                .hausFont(.chromeEmphasized)
                .foregroundStyle(HausPlatformColor.ink)
                .frame(maxWidth: .infinity, minHeight: HausDensity.hitTarget)
                .contentShape(.rect)
        }
        .buttonStyle(.pressableRow)
        .disabled(log.isLoadingOlder)
        .padding(.vertical, 12)
        .hausPlainRow()
    }

    private func note(_ text: String) -> some View {
        Text(text)
            .hausFont(.chrome)
            .foregroundStyle(HausPlatformColor.mutedInk)
            .frame(maxWidth: .infinity)
            .padding(.vertical, 48)
            .hausPlainRow()
    }
}
