import HausModels
import SwiftUI

/// The identity: the activity disc and the truncating title over the header's one line
/// (`TaskChatHeaderPresentation.line`).
struct TaskChatTitle: View {
    let header: TaskChatHeaderPresentation
    let outage: String?
    let onOpenPullRequest: (PullRequestReading) -> Void
    var alignment: HorizontalAlignment = .center

    @Environment(\.isDenseDetail) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var denseTitleSize = HausTextRole.denseDetailTitle.size
    @ScaledMetric(relativeTo: .caption) private var denseLineSize: CGFloat = 12

    var body: some View {
        VStack(alignment: alignment, spacing: 1) {
            HStack(spacing: 7) {
                TaskActivityDisc(state: header.disc, size: isDense ? 14 : 16, surface: HausPlatformColor.canvas)
                Text(header.title)
                    .font(isDense
                        ? HausFont.font(size: denseTitleSize, weight: .semibold)
                        : HausFont.font(size: 17, weight: .medium))
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(1)
                    .truncationMode(.tail)
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(header.title)
            .accessibilityValue(header.disc.label)
            .accessibilityAddTraits(.isHeader)
            // The pull request's target reaches up beside the title, so the title is put first.
            .accessibilitySortPriority(1)
            line.font(isDense ? HausFont.font(size: denseLineSize) : .caption)
        }
        .accessibilityElement(children: .contain)
    }

    @ViewBuilder
    private var line: some View {
        switch header.line(outage: outage) {
        case .text(let text):
            Text(text)
                .foregroundStyle(HausPlatformColor.mutedInk)
                .accessibilityHidden(true)
        case .pull(let pull):
            TaskHeaderPullButton(pull: pull, onOpen: onOpenPullRequest)
        }
    }
}

/// `PR #524 · Approved` under the title, which opens the pull request's page.
private struct TaskHeaderPullButton: View {
    /// Carries the line to a 44pt target: up over the title, which takes no taps, and barely down,
    /// where the transcript starts.
    private static let reach = EdgeInsets(top: 22, leading: 8, bottom: 8, trailing: 8)

    let pull: TaskHeaderPull
    let onOpen: (PullRequestReading) -> Void

    @ScaledMetric(relativeTo: .caption) private var glyph: CGFloat = 12

    var body: some View {
        Button {
            if let reading = pull.reading { onOpen(reading) }
        } label: {
            HStack(spacing: 4) {
                HausIcon(pull.mark.icon, size: glyph, weight: 1.8)
                Text(pull.line).lineLimit(1)
            }
            .foregroundStyle(pull.mark.color)
            .padding(Self.reach)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .allowsHitTesting(pull.reading != nil)
        .padding(EdgeInsets(
            top: -Self.reach.top, leading: -Self.reach.leading,
            bottom: -Self.reach.bottom, trailing: -Self.reach.trailing
        ))
    }
}
