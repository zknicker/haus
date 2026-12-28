import SwiftUI

/// What two Captains said to each other, folded into one outlined row that
/// opens in place, as wide as an Agent's longest bubble.
struct CaptainExchangeRow<Line: View>: View {
    let exchange: CaptainExchange
    let isOpen: Bool
    let onToggle: () -> Void
    @ViewBuilder let line: (CaptainExchange.Line) -> Line

    @Environment(\.dynamicTypeSize) private var dynamicTypeSize
    @ScaledMetric(relativeTo: .subheadline) private var lineHeight = TranscriptBubbleMetrics.lineHeight
    @ScaledMetric(relativeTo: .subheadline) private var faceSize = CaptainExchangeMetrics.faceSize

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Button(action: onToggle) { header }
                .buttonStyle(.pressableRow(cornerRadius: radius))
                .accessibilityLabel(accessibilityLabel)
                .accessibilityValue(isOpen ? "Expanded" : "Collapsed")
            if isOpen {
                VStack(alignment: .leading, spacing: 12) {
                    ForEach(exchange.lines) { line($0) }
                }
                .padding(.top, 6)
                .padding(.bottom, 14)
                .padding(.leading, CaptainExchangeMetrics.leadingPadding)
                .padding(.trailing, TranscriptBubbleMetrics.horizontalPadding)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .overlay {
            MessageBubble.shape(radius: radius)
                .strokeBorder(HausPlatformColor.hairline)
                .allowsHitTesting(false)
        }
    }

    @ViewBuilder
    private var header: some View {
        Group {
            if dynamicTypeSize > .xLarge {
                VStack(alignment: .leading, spacing: 4) {
                    ViewThatFits(in: .horizontal) {
                        HStack(spacing: 8) {
                            faces
                            names
                        }
                        VStack(alignment: .leading, spacing: 4) {
                            faces
                            names.lineLimit(nil)
                        }
                    }
                    if !isOpen { latest }
                    count
                }
            } else if isOpen {
                title
            } else {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 8) {
                        faces
                        names
                        latest.frame(
                            minWidth: 0,
                            idealWidth: CaptainExchangeMetrics.latestWidth,
                            maxWidth: .infinity,
                            alignment: .leading
                        )
                        count
                    }
                    .frame(minHeight: lineHeight)
                    VStack(alignment: .leading, spacing: 2) {
                        title
                        latest
                    }
                }
            }
        }
        .lineLimit(1)
        .padding(.vertical, TranscriptBubbleMetrics.verticalPadding)
        .padding(.leading, CaptainExchangeMetrics.leadingPadding)
        .padding(.trailing, TranscriptBubbleMetrics.horizontalPadding)
        .frame(maxWidth: .infinity, minHeight: lineHeight + 2 * TranscriptBubbleMetrics.verticalPadding, alignment: .leading)
        .contentShape(.rect)
    }

    private var title: some View {
        HStack(spacing: 8) {
            faces
            names.frame(maxWidth: .infinity, alignment: .leading)
            count.fixedSize()
        }
        .frame(minHeight: lineHeight)
    }

    private var faces: some View {
        HStack(spacing: -6) {
            face(exchange.owner)
            face(exchange.other)
                .background {
                    RoundedRectangle.haus(HausRadius.captain(side: faceSize) + 2)
                        .fill(HausPlatformColor.canvas)
                        .padding(-2)
                }
        }
    }

    private func face(_ captain: MessageAuthorPresentation) -> some View {
        CaptainAvatarMark(name: captain.name, url: captain.avatarURL, side: faceSize)
    }

    private var names: some View {
        Text("\(exchange.owner.name) and \(exchange.other.name)")
            .hausFont(.captainExchangeNames)
            .foregroundStyle(HausPlatformColor.ink)
    }

    private var latest: some View {
        Text(exchange.latest)
            .hausFont(.chrome)
            .foregroundStyle(HausPlatformColor.mutedInk)
    }

    private var count: some View {
        Text(exchange.countLabel)
            .hausFont(.denseMetadataRole)
            .foregroundStyle(HausPlatformColor.mutedInk)
            .monospacedDigit()
    }

    private var accessibilityLabel: String {
        let names = "\(exchange.owner.name) and \(exchange.other.name)"
        return (isOpen ? [names, exchange.countLabel] : [names, exchange.latest, exchange.countLabel]).joined(separator: ", ")
    }

    private var radius: CGFloat {
        TranscriptBubbleMetrics.radius(lineHeight: lineHeight)
    }
}

enum CaptainExchangeMetrics {
    static let faceSize: CGFloat = 20
    static let leadingPadding: CGFloat = 10
    /// The least of the latest line worth showing beside the names.
    static let latestWidth: CGFloat = 120
}

extension HausTextRole {
    static let captainExchangeNames = HausTextRole(size: 15, weight: .semibold, textStyle: .subheadline)
}
