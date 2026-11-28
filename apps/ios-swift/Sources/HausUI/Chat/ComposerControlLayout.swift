import SwiftUI

/// Keeps composer controls alive while their positions interpolate between compact and focused UI.
///
/// Subviews, in order: the plus, the text field, and send.
struct ComposerControlLayout: Layout {
    var expansion: CGFloat
    /// The tallest the collapsed pill lets its one line of text be. Scaled by
    /// the caller with Dynamic Type, so an accessibility size grows the pill
    /// instead of clipping the placeholder.
    var compactFieldHeightLimit: CGFloat = 24
    /// The collapsed pill's floor, the send circle's diameter at the default
    /// size; scaled by the caller too.
    var compactMinimumHeight: CGFloat = 36
    /// The dense surface's geometry where it differs from the phone's.
    var geometry = ComposerMetrics.regular

    /// Text zone floor when expanded, so a single line sits close to the controls row
    /// instead of leaving the reference's tall dead space beneath it.
    static let expandedFieldMinimumHeight: CGFloat = 26
    /// Gap between the text zone and the controls row when expanded.
    static let expandedRowSpacing: CGFloat = 14
    /// Breathing room between the shell's inner edge and the text when expanded. With the shell's
    /// own 7pt padding this lands the text 17pt in from the glass edge.
    static let expandedFieldInset: CGFloat = 10
    /// Gap between the plus button and the placeholder in the collapsed pill.
    static let compactFieldGap: CGFloat = 10
    /// Gap between the placeholder and the send button in the collapsed pill.
    static let compactSendGap: CGFloat = 8

    static func expandedFieldWidth(inWidth width: CGFloat, inset: CGFloat = expandedFieldInset) -> CGFloat {
        max(0, width - (inset * 2))
    }

    static func compactFieldWidth(
        inWidth width: CGFloat,
        attachmentWidth: CGFloat,
        sendWidth: CGFloat,
        fieldGap: CGFloat = compactFieldGap
    ) -> CGFloat {
        max(0, width - attachmentWidth - sendWidth - fieldGap - compactSendGap)
    }

    var animatableData: CGFloat {
        get { expansion }
        set { expansion = newValue }
    }

    func sizeThatFits(
        proposal: ProposedViewSize,
        subviews: Subviews,
        cache: inout ()
    ) -> CGSize {
        guard subviews.count == 3 else { return .zero }
        return metrics(width: proposal.width, subviews: subviews).size
    }

    func placeSubviews(
        in bounds: CGRect,
        proposal: ProposedViewSize,
        subviews: Subviews,
        cache: inout ()
    ) {
        guard subviews.count == 3 else { return }
        let layout = metrics(width: bounds.width, subviews: subviews)

        for (subview, frame) in zip(subviews, layout.frames) {
            subview.place(
                at: CGPoint(x: bounds.minX + frame.minX, y: bounds.minY + frame.minY),
                anchor: .topLeading,
                proposal: ProposedViewSize(frame.size)
            )
        }
    }

    private func metrics(width: CGFloat?, subviews: Subviews) -> Metrics {
        let progress = min(max(expansion, 0), 1)
        let sendSize = subviews[2].sizeThatFits(.unspecified)
        let leadingLimit = width.map { ProposedViewSize(width: max(0, $0 - sendSize.width - Self.compactSendGap), height: nil) }
        let attachmentSize = subviews[0].sizeThatFits(leadingLimit ?? .unspecified)
        let proposedWidth = width ?? attachmentSize.width + sendSize.width + 180
        let fieldInset = geometry.fieldInset
        let rowSpacing = geometry.rowSpacing
        let expandedFieldWidth = Self.expandedFieldWidth(inWidth: proposedWidth, inset: fieldInset)
        let naturalFieldHeight = subviews[1].sizeThatFits(
            ProposedViewSize(width: expandedFieldWidth, height: nil)
        ).height
        let compactFieldHeight = min(naturalFieldHeight, compactFieldHeightLimit)
        let controlsHeight = max(attachmentSize.height, sendSize.height)
        let compactHeight = max(compactMinimumHeight, controlsHeight, compactFieldHeight)
        let expandedHeight = Self.expandedTopHeight(forFieldHeight: naturalFieldHeight)
            + rowSpacing + controlsHeight
        let expandedFieldHeight = expandedHeight - rowSpacing - controlsHeight
        let totalHeight = interpolate(compactHeight, expandedHeight, progress: progress)

        // The plus and send are bottom-anchored in both end states, so during the morph they stay
        // glued to the growing shell's bottom edge. Animating their y on its own (faster) schedule
        // made them sag below their resting spot mid-expansion while the height caught up.
        let controlsRowY = Self.controlsRowMinY(totalHeight: totalHeight, controlsHeight: controlsHeight)
        let attachmentFrame = CGRect(
            x: 0,
            y: controlsRowY + (controlsHeight - attachmentSize.height) / 2,
            width: attachmentSize.width,
            height: attachmentSize.height
        )
        // The field keeps the card's width and its text's full height in both shapes, so the morph
        // only moves it: its text never rewraps, and a hosted view whose size never animates is
        // never clipped mid-flight. The caller masks it to the pill's one line.
        let fieldFrame = CGRect(
            x: interpolate(attachmentSize.width + geometry.fieldGap, fieldInset, progress: progress),
            y: interpolate((compactHeight - compactFieldHeight) / 2, 0, progress: progress),
            width: expandedFieldWidth,
            height: expandedFieldHeight
        )
        let sendFrame = CGRect(
            x: proposedWidth - sendSize.width,
            y: controlsRowY + (controlsHeight - sendSize.height) / 2,
            width: sendSize.width,
            height: sendSize.height
        )

        return Metrics(
            size: CGSize(width: proposedWidth, height: totalHeight),
            frames: [attachmentFrame, fieldFrame, sendFrame]
        )
    }

    private func interpolate(_ start: CGFloat, _ end: CGFloat, progress: CGFloat) -> CGFloat {
        start + ((end - start) * progress)
    }

    static func expandedTopHeight(forFieldHeight fieldHeight: CGFloat) -> CGFloat {
        max(expandedFieldMinimumHeight, fieldHeight)
    }

    /// The controls row hugs the layout's bottom edge at every expansion value, so the plus and
    /// send never move relative to the shell's bottom while the top edge grows.
    static func controlsRowMinY(totalHeight: CGFloat, controlsHeight: CGFloat) -> CGFloat {
        totalHeight - controlsHeight
    }

    private struct Metrics {
        let size: CGSize
        let frames: [CGRect]
    }
}
