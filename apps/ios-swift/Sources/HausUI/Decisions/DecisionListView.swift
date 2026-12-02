import SwiftUI

/// The Inbox: a greeting with how many Decisions wait, then each open
/// Decision in the order it arrived. A row opens its Decision; swiping it
/// offers Skip, which asks why.
struct DecisionListView: View {
    @Bindable var model: DecisionsModel
    let viewerName: String
    let faces: [String: Image]
    let onOpen: (String) -> Void
    let onAsk: () -> Void

    var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            List {
                greeting(now: context.date)
                    .listRowInsets(EdgeInsets(top: 4, leading: 20, bottom: 12, trailing: 20))
                    .listRowSeparator(.hidden)
                    .listRowBackground(Color.clear)
                if model.open.isEmpty {
                    DecisionsEmptyView(onAsk: onAsk)
                        .listRowSeparator(.hidden)
                        .listRowBackground(Color.clear)
                }
                ForEach(model.open) { decision in
                    Button { onOpen(decision.id) } label: {
                        DecisionRow(decision: decision, face: faces[decision.author.captainID], now: context.date)
                    }
                    .buttonStyle(.plain)
                    .listRowInsets(EdgeInsets(top: 0, leading: 20, bottom: 0, trailing: 20))
                    .listRowBackground(Color.clear)
                    .alignmentGuide(.listRowSeparatorLeading) { _ in 48 }
                    .swipeActions(edge: .trailing) {
                        Button("Skip", systemImage: "arrow.uturn.forward") { model.skipping = decision }
                            .tint(HausPlatformColor.mutedInk)
                    }
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
        }
        .background(HausPlatformColor.canvas)
        .navigationTitle("Inbox")
    }

    private func greeting(now: Date) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("\(Self.salutation(at: now)) \(viewerName)")
                .hausFont(.denseDetailTitle)
                .foregroundStyle(HausPlatformColor.mutedInk)
            Text(model.open.count == 1 ? "1 thing needs you" : "\(model.open.count) things need you")
                .font(HausFont.font(size: 24, weight: .semibold))
                .foregroundStyle(HausPlatformColor.ink)
        }
        .opacity(model.open.isEmpty ? 0 : 1)
    }

    private static func salutation(at date: Date) -> String {
        switch Calendar.current.component(.hour, from: date) {
        case 5..<12: "Good morning"
        case 12..<17: "Good afternoon"
        default: "Good evening"
        }
    }
}
