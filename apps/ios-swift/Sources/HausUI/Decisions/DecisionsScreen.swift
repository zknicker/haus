import SwiftUI

/// The Inbox, pushed from Home's Inbox entry: the open Decisions, and the
/// selected one pushed full screen. Answering closes it, shows "Sent to
/// <Captain>", and opens the next; skipping asks why first. Lives inside the
/// caller's navigation stack. Prototype.
public struct DecisionsScreen: View {
    @Bindable private var model: DecisionsModel
    private let viewerName: String
    private let faces: [String: Image]
    private let onAsk: () -> Void

    public init(model: DecisionsModel, viewerName: String, faces: [String: Image], onAsk: @escaping () -> Void) {
        self.model = model
        self.viewerName = viewerName
        self.faces = faces
        self.onAsk = onAsk
    }

    public var body: some View {
        DecisionListView(model: model, viewerName: viewerName, faces: faces, onOpen: open, onAsk: onAsk)
            .navigationDestination(item: $model.selectedID) { _ in detail }
            .sheet(item: $model.skipping) { decision in
                DecisionSkipSheet(decision: decision) { _, _ in model.skip(decision) }
            }
    }

    @ViewBuilder
    private var detail: some View {
        Group {
            if let decision = model.selected {
                DecisionDetailView(
                    decision: decision,
                    face: faces[decision.author.captainID],
                    onAnswer: { model.answer(decision) },
                    onSkip: { model.skipping = decision }
                )
                .id(decision.id)
            } else {
                EmptyDetail(hint: "Nothing needs you")
            }
        }
        .overlay(alignment: .top) { sentBanner }
        .animation(.spring(duration: 0.35, bounce: 0.2), value: model.sent)
        .onDisappear { model.dismissSent() }
    }

    @ViewBuilder
    private var sentBanner: some View {
        if let sent = model.sent {
            Label("Sent to \(sent.captainName)", systemImage: "checkmark.circle.fill")
                .hausFont(.toast)
                .foregroundStyle(HausPlatformColor.ink)
                .symbolRenderingMode(.multicolor)
                .padding(.horizontal, 16)
                .frame(height: 40)
                .glassEffect(.regular, in: .capsule)
                .padding(.top, 8)
                .transition(.move(edge: .top).combined(with: .opacity))
        }
    }

    private func open(_ id: String) {
        model.dismissSent()
        model.selectedID = id
    }
}
