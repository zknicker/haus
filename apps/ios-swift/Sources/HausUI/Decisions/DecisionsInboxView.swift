import SwiftUI

/// The Inbox (ADR 0066): a greeting with how many Decisions wait, then each
/// open Decision in the order it arrived. A row opens its Decision. Blank
/// until the first read lands; the empty state only once it is truly empty.
/// It is the Inbox tab's root.
public struct DecisionsInboxView: View {
    private let decisions: [DecisionPresentation]?
    /// The Decision the content pane beside the list shows.
    private let selectedID: String?
    private let viewerName: String?
    private let sentTo: String?
    private let onOpen: (String) -> Void
    private let onAsk: () -> Void
    private let onRefresh: () async -> Void
    private let onDismissSent: () -> Void

    /// - Parameter sentTo: the asker the last answer went to, for "Sent to
    ///   <Captain>".
    public init(
        decisions: [DecisionPresentation]?,
        selectedID: String? = nil,
        viewerName: String?,
        sentTo: String?,
        onOpen: @escaping (String) -> Void,
        onAsk: @escaping () -> Void,
        onRefresh: @escaping () async -> Void,
        onDismissSent: @escaping () -> Void
    ) {
        self.decisions = decisions
        self.selectedID = selectedID
        self.viewerName = viewerName
        self.sentTo = sentTo
        self.onOpen = onOpen
        self.onAsk = onAsk
        self.onRefresh = onRefresh
        self.onDismissSent = onDismissSent
    }

    public var body: some View {
        TimelineView(.periodic(from: .now, by: 60)) { context in
            List {
                if let decisions {
                    if decisions.isEmpty {
                        DecisionsEmptyView(onAsk: onAsk)
                            .listRowSeparator(.hidden)
                            .listRowBackground(Color.clear)
                    } else {
                        greeting(count: decisions.count, now: context.date)
                            .listRowInsets(EdgeInsets(top: 4, leading: 20, bottom: 12, trailing: 20))
                            .listRowSeparator(.hidden)
                            .listRowBackground(Color.clear)
                    }
                    ForEach(decisions) { decision in
                        Button { onOpen(decision.id) } label: {
                            DecisionRow(decision: decision, now: context.date)
                        }
                        .buttonStyle(.plain)
                        .listSelection(decision.id == selectedID)
                        .listRowInsets(EdgeInsets(top: 0, leading: 20, bottom: 0, trailing: 20))
                        .listRowBackground(Color.clear)
                        .alignmentGuide(.listRowSeparatorLeading) { _ in 48 }
                    }
                }
            }
            .listStyle(.plain)
            .scrollContentBackground(.hidden)
            .reportsChromeScroll()
            .animation(.default, value: decisions)
        }
        .background(HausPlatformColor.canvas)
        .overlay(alignment: .top) { DecisionSentBanner(sentTo: sentTo, onDismiss: onDismissSent) }
        .refreshable { await onRefresh() }
        .task { await onRefresh() }
        .hausScreenTitle("Inbox")
    }

    private func greeting(count: Int, now: Date) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text([Self.salutation(at: now), viewerName].compactMap(\.self).joined(separator: " "))
                .hausFont(.denseDetailTitle)
                .foregroundStyle(HausPlatformColor.mutedInk)
            Text(Self.countLine(count))
                .font(HausFont.font(size: 24, weight: .semibold))
                .foregroundStyle(HausPlatformColor.ink)
                .contentTransition(.numericText())
        }
    }

    /// "1 thing needs you", "5 things need you", or "Nothing needs you".
    public static func countLine(_ count: Int) -> String {
        switch count {
        case 0: "Nothing needs you"
        case 1: "1 thing needs you"
        default: "\(count) things need you"
        }
    }

    private static func salutation(at date: Date) -> String {
        switch Calendar.current.component(.hour, from: date) {
        case 5..<12: "Good morning"
        case 12..<17: "Good afternoon"
        default: "Good evening"
        }
    }
}

/// "Sent to <Captain>" after an answer, at the top of the screen, for a
/// moment.
struct DecisionSentBanner: View {
    let sentTo: String?
    let onDismiss: () -> Void

    var body: some View {
        Group {
            if let sentTo {
                Label("Sent to \(sentTo)", systemImage: "checkmark.circle.fill")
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
        .animation(.spring(duration: 0.35, bounce: 0.2), value: sentTo)
        .task(id: sentTo) {
            guard sentTo != nil else { return }
            try? await Task.sleep(for: .seconds(2.5))
            guard !Task.isCancelled else { return }
            onDismiss()
        }
    }
}
