import SwiftUI

/// A compact card for one ```page fence under the message that linked it —
/// the App's `WidgetArtifactCard`: a document glyph in its own box, the page's
/// title over `Page · path`, and a trailing chevron. The card reads nothing;
/// tapping it opens the page in a sheet, which reads it from the Agent's
/// workspace then. In the dense stream it is one 46 pt row whose second
/// line is "Page", or "Page · name" when the title is not the file's name.
struct ArtifactCard: View {
    let artifact: ArtifactSegment
    /// The Agent whose workspace holds the page: the message's author.
    let agentID: String

    @Environment(\.denseTranscript) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var markSize: CGFloat = 36
    @ScaledMetric(relativeTo: .subheadline) private var denseMarkSize = HausDensity.attachmentTile
    @ScaledMetric(relativeTo: .subheadline) private var denseHeight = HausDensity.attachmentCardHeight

    var body: some View {
        Button {
            ArtifactPagePresenter.present(artifact, agentID: agentID)
        } label: {
            if isDense { denseLabel } else { regularLabel }
        }
        .buttonStyle(.pressableRow(cornerRadius: cornerRadius))
        .accessibilityLabel("Page: \(artifact.displayTitle)")
        .accessibilityHint("Opens the page.")
    }

    private var regularLabel: some View {
        HStack(spacing: 12) {
            HausIcon(.document, size: markSize * 0.45)
                .foregroundStyle(.secondary)
                .frame(width: markSize, height: markSize)
                .background(
                    HausPlatformColor.label.opacity(0.05),
                    in: .haus(HausRadius.mark(side: markSize))
                )
            VStack(alignment: .leading, spacing: 1) {
                Text(artifact.displayTitle)
                    .font(.subheadline.weight(.medium))
                    .foregroundStyle(.primary)
                Text("Page · \(artifact.path)")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
            }
            .lineLimit(1)
            .truncationMode(.middle)
            .frame(maxWidth: .infinity, alignment: .leading)
            chevron
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .background(
            HausPlatformColor.label.opacity(0.035),
            in: .haus(Self.cornerRadius)
        )
        .overlay {
            RoundedRectangle.haus(Self.cornerRadius)
                .strokeBorder(HausPlatformColor.separator.opacity(0.6), lineWidth: 0.5)
        }
        .frame(maxWidth: 420, alignment: .leading)
        .contentShape(.haus(Self.cornerRadius))
    }

    private var denseLabel: some View {
        HStack(spacing: 10) {
            HausIcon(.document, size: denseMarkSize * 0.5)
                .foregroundStyle(.secondary)
                .frame(width: denseMarkSize, height: denseMarkSize)
                .background(
                    HausPlatformColor.label.opacity(0.05),
                    in: .rect(cornerRadius: 7, style: .continuous)
                )
            VStack(alignment: .leading, spacing: 0) {
                Text(artifact.displayTitle)
                    .hausFont(.denseListTitle)
                    .foregroundStyle(HausPlatformColor.label)
                Text(denseDescription)
                    .hausFont(.denseMetadata)
                    .foregroundStyle(HausPlatformColor.mutedInk)
            }
            .lineLimit(1)
            .truncationMode(.middle)
            .frame(maxWidth: .infinity, alignment: .leading)
            chevron
        }
        .padding(.horizontal, 9)
        .frame(maxWidth: 420, minHeight: denseHeight, alignment: .leading)
        .background(DenseCardSurface())
        .contentShape(.rect(cornerRadius: HausDensity.radiusSmall, style: .continuous))
    }

    private var chevron: some View {
        Image(systemName: "chevron.right")
            .font(.footnote.weight(.semibold))
            .foregroundStyle(.tertiary)
            .accessibilityHidden(true)
    }

    /// The desktop card's one fact per line: the file's name only when the
    /// title is not already it.
    private var denseDescription: String {
        let fileName = artifact.path.split(separator: "/").last.map(String.init) ?? artifact.path
        return artifact.displayTitle == fileName ? "Page" : "Page · \(fileName)"
    }

    private var cornerRadius: CGFloat {
        isDense ? HausDensity.radiusSmall : Self.cornerRadius
    }

    static let cornerRadius: CGFloat = HausRadius.medium
}
