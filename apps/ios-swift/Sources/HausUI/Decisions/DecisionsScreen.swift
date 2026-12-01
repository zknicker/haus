import HausModels
import SwiftUI

/// Decisions: the person's queue of open decisions across Captains and
/// Tasks. At regular width the queue leads and the selected decision fills
/// the content column; compact pushes it. Answering sends, shows "Sent to
/// <Captain> · Undo", and moves to the next decision. Prototype.
public struct DecisionsScreen: View {
    @Bindable private var model: DecisionsModel
    private let faces: [String: Image]
    private let onAsk: () -> Void

    @State private var column = ListColumn.full
    @State private var path: [String] = []
    @Environment(\.horizontalSizeClass) private var sizeClass

    public init(model: DecisionsModel, faces: [String: Image], onAsk: @escaping () -> Void) {
        self.model = model
        self.faces = faces
        self.onAsk = onAsk
    }

    public var body: some View {
        Group {
            if sizeClass == .regular {
                AdaptiveSplitView(column: $column) {
                    NavigationStack { list }
                } content: {
                    NavigationStack { detail }
                }
            } else {
                NavigationStack(path: $path) {
                    list.navigationDestination(for: String.self) { _ in detail }
                }
            }
        }
        .overlay(alignment: .top) { sentBanner }
        .animation(.spring(duration: 0.35, bounce: 0.2), value: model.sent)
        .sheet(item: $model.skipping) { decision in
            DecisionSkipSheet(decision: decision) { model.hide(decision, reason: $0) }
        }
        .onChange(of: model.selectedID) { _, id in
            if sizeClass != .regular { path = id.map { [$0] } ?? [] }
        }
    }

    private var list: some View {
        DecisionListView(model: model, faces: faces, onOpen: open, onAsk: onAsk)
    }

    @ViewBuilder
    private var detail: some View {
        if let decision = model.selected {
            DecisionDetailView(decision: decision, face: faces[decision.author.captainID]) { outcome in
                model.answer(decision, with: outcome)
            }
            .id(decision.id)
        } else {
            EmptyDetail(hint: model.open.isEmpty ? "Nothing needs you" : "Choose a decision")
        }
    }

    @ViewBuilder
    private var sentBanner: some View {
        if let sent = model.sent {
            HStack(spacing: 10) {
                Image(systemName: "checkmark.circle.fill")
                    .foregroundStyle(HausPlatformColor.positive)
                Text("Sent to \(sent.decision.author.captainName)")
                    .foregroundStyle(HausPlatformColor.ink)
                Text("·").foregroundStyle(HausPlatformColor.faintInk)
                Button("Undo") { model.undo() }
                    .foregroundStyle(HausPlatformColor.accentInk)
            }
            .hausFont(.toast)
            .padding(.horizontal, 16)
            .frame(height: 40)
            .glassEffect(.regular, in: .capsule)
            .padding(.top, 56)
            .transition(.move(edge: .top).combined(with: .opacity))
        }
    }

    private func open(_ id: String) {
        model.dismissSent()
        model.selectedID = id
        if sizeClass != .regular { path = [id] }
    }
}
