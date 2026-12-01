import SwiftUI

/// The queue: Needs you, In progress, and Closed as chips over ranked rows.
/// A row opens its decision; swiping it offers Skip.
struct DecisionListView: View {
    @Bindable var model: DecisionsModel
    let faces: [String: Image]
    let onOpen: (String) -> Void
    let onAsk: () -> Void

    var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            List {
                chips
                    .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 8, trailing: 0))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                rows(now: context.date)
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .environment(\.defaultMinListRowHeight, 0)
        }
        .background(HausPlatformColor.canvas)
        .hausScreenTitle("Decisions")
    }

    private var chips: some View {
        FilterChipRow {
            FilterChip("Needs you \(model.open.count)", isSelected: model.filter == .needsYou) { model.filter = .needsYou }
            FilterChip("In progress \(model.working.count)", isSelected: model.filter == .inProgress) { model.filter = .inProgress }
            FilterChip("Closed", isSelected: model.filter == .closed) { model.filter = .closed }
        }
    }

    @ViewBuilder
    private func rows(now: Date) -> some View {
        switch model.filter {
        case .needsYou:
            if model.open.isEmpty {
                DecisionsEmptyView(onAsk: onAsk).listRowStyle()
            }
            ForEach(model.open) { decision in
                Button { onOpen(decision.id) } label: {
                    DecisionRow(decision: decision, face: faces[decision.author.captainID], now: now)
                        .padding(.horizontal, HausDensity.rowPadding)
                        .listSelection(model.selectedID == decision.id)
                }
                .buttonStyle(.plain)
                .listRowStyle()
                .swipeActions(edge: .trailing) {
                    Button("Skip", systemImage: "arrow.uturn.forward") { model.skipping = decision }
                        .tint(HausPlatformColor.mutedInk)
                }
            }
        case .inProgress:
            ForEach(model.working) { work in
                DenseListRow(title: work.title) {
                    DecisionFace(author: work.author, face: faces[work.author.captainID], side: HausDensity.listAvatar)
                } subtitle: {
                    Text("\(work.author.label) · working")
                } trailing: {
                    DenseListTrailing(time: HausCompactRelativeTime.label(for: work.startedAt, now: now), isUnread: false)
                }
                .padding(.horizontal, HausDensity.rowPadding)
                .listRowStyle()
            }
        case .closed:
            ForEach(model.closed) { closed in
                DenseListRow(title: closed.decision.question) {
                    DecisionFace(author: closed.decision.author, face: faces[closed.decision.author.captainID], side: HausDensity.listAvatar)
                } subtitle: {
                    Text(closed.outcome)
                }
                .padding(.horizontal, HausDensity.rowPadding)
                .listRowStyle()
            }
        }
    }
}

private extension View {
    func listRowStyle() -> some View {
        listRowInsets(EdgeInsets(top: 0, leading: HausDensity.rowInset, bottom: 0, trailing: HausDensity.rowInset))
            .listRowSeparator(.hidden)
            .listRowBackground(Color.clear)
    }
}
