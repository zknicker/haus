import SwiftUI

/// A list column row at the Duo's dense scale, with the desktop sidebar's
/// anatomy: a 24 pt mark, 12 pt to a 14 pt label that turns medium when the
/// row is unread or selected, an optional 13 pt subtitle, and a trailing
/// accessory. One line rests at 32 pt, near the desktop's 30 px row, and two
/// at 50 pt; both grow with Dynamic Type.
struct DenseListRow<Lead: View, Subtitle: View, Trailing: View>: View {
    private let title: String
    private let key: String?
    private let isUnread: Bool
    private let lead: Lead
    private let subtitle: Subtitle
    private let trailing: Trailing

    @Environment(\.isListRowSelected) private var isSelected
    @ScaledMetric(relativeTo: .subheadline) private var leadSide = HausDensity.listAvatar
    @ScaledMetric(relativeTo: .subheadline) private var oneLine = HausDensity.rowOneLine
    @ScaledMetric(relativeTo: .subheadline) private var twoLine = HausDensity.rowTwoLine

    /// `key` leads the label in the muted monospace, as a Task's code does.
    init(
        title: String,
        key: String? = nil,
        isUnread: Bool = false,
        @ViewBuilder lead: () -> Lead,
        @ViewBuilder subtitle: () -> Subtitle,
        @ViewBuilder trailing: () -> Trailing
    ) {
        self.title = title
        self.key = key
        self.isUnread = isUnread
        self.lead = lead()
        self.subtitle = subtitle()
        self.trailing = trailing()
    }

    /// With a subtitle the trailing accessory sits on the title's baseline.
    var body: some View {
        HStack(spacing: HausDensity.leadGap) {
            lead.frame(width: leadSide, height: leadSide)
            VStack(alignment: .leading, spacing: HausDensity.titleGap) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    if let key {
                        Text(key)
                            .hausFont(.denseListSubtitle)
                            .monospaced()
                            .foregroundStyle(HausPlatformColor.mutedInk)
                            .fixedSize()
                            .padding(.trailing, -2)
                    }
                    Text(title)
                        .hausFont(isUnread || isSelected ? .denseRowLabelEmphasized : .denseRowLabel)
                        .foregroundStyle(HausPlatformColor.ink)
                        .lineLimit(1)
                    if hasSubtitle {
                        Spacer(minLength: 0)
                        trailing
                    }
                }
                if hasSubtitle {
                    HStack(spacing: 4) { subtitle }
                        .hausFont(.denseListSubtitle)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .lineLimit(1)
                }
            }
            if !hasSubtitle {
                Spacer(minLength: 8)
                trailing
            }
        }
        .padding(.vertical, HausDensity.rowVerticalPadding)
        .frame(minHeight: hasSubtitle ? twoLine : oneLine)
        .contentShape(.rect)
    }

    private var hasSubtitle: Bool {
        Subtitle.self != EmptyView.self
    }
}

extension DenseListRow where Subtitle == EmptyView {
    init(
        title: String,
        isUnread: Bool = false,
        @ViewBuilder lead: () -> Lead,
        @ViewBuilder trailing: () -> Trailing
    ) {
        self.init(title: title, isUnread: isUnread, lead: lead, subtitle: { EmptyView() }, trailing: trailing)
    }
}

extension DenseListRow where Trailing == EmptyView {
    init(
        title: String,
        isUnread: Bool = false,
        @ViewBuilder lead: () -> Lead,
        @ViewBuilder subtitle: () -> Subtitle
    ) {
        self.init(title: title, isUnread: isUnread, lead: lead, subtitle: subtitle, trailing: { EmptyView() })
    }
}

/// A dense row's trailing time over the desktop's fixed 16 pt unread slot, a
/// 6 pt accent dot, so times on read and unread rows end on one edge.
struct DenseListTrailing: View {
    var time: String?
    let isUnread: Bool

    @ScaledMetric(relativeTo: .caption) private var dot = HausDensity.unreadDot
    @ScaledMetric(relativeTo: .caption) private var slot = HausDensity.unreadSlot

    var body: some View {
        HStack(spacing: 4) {
            if let time {
                Text(time)
                    .hausFont(.denseMetadata)
                    .foregroundStyle(HausPlatformColor.faintInk)
                    .monospacedDigit()
            }
            Circle()
                .fill(HausPlatformColor.accent)
                .frame(width: dot, height: dot)
                .opacity(isUnread ? 1 : 0)
                .frame(width: slot, height: slot)
                .accessibilityHidden(true)
        }
    }
}
