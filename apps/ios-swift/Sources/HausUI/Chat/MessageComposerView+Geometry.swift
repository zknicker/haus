import SwiftUI

/// The composer's shape: which metrics it draws with, when it is the pill or
/// the card, and how wide its one-line field is.
extension MessageComposerView {
    var metrics: ComposerMetrics { .of(isDense: isDense) }

    var controlHeight: CGFloat { isDense ? denseControlHeight : controlDiameter }

    var sendWidth: CGFloat { isDense ? denseControlWidth : controlDiameter }

    var compactFieldHeightLimit: CGFloat { isDense ? denseFieldHeightLimit : regularFieldHeightLimit }

    /// The height the transcript keeps clear: the pill, or beside a Task the
    /// two-tier card with one line, so the chip never covers the newest row.
    var restingHeight: CGFloat {
        guard isDense, taskChip != nil else { return controlHeight + metrics.verticalInset * 2 }
        return metrics.expandedTextTopInset
            + ComposerControlLayout.expandedTopHeight(forFieldHeight: denseFieldHeightLimit)
            + metrics.rowSpacing
            + controlHeight
            + metrics.verticalInset
    }

    var canAttach: Bool {
        allowsAttachments && interaction.remainingCapacity > 0
    }

    /// The pill's field width: the card less its inset, the leading controls, and send.
    var compactFieldWidth: CGFloat {
        ComposerControlLayout.compactFieldWidth(
            inWidth: surfaceWidth - metrics.horizontalInset * 2,
            attachmentWidth: leadingWidth,
            sendWidth: sendWidth,
            fieldGap: metrics.fieldGap
        )
    }

    var canSend: Bool {
        !interaction.isPreparingAttachment
            && (!text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
                || !interaction.attachments.isEmpty)
    }

    /// At regular width a Task chip takes the card's bottom tier, so the
    /// field keeps the whole top row.
    var isExpanded: Bool {
        Self.shouldExpand(
            isFocused: isTextFocused || isReissuingFocus,
            draftFitsOneLine: draftFitsOneLine,
            hasAttachments: !interaction.attachments.isEmpty,
            isPreparingAttachment: interaction.isPreparingAttachment
        ) || (isDense && taskChip != nil)
    }

    var collapsesDraft: Bool { !isExpanded && !draftFitsOneLine && !text.isEmpty }

    var surfaceCornerRadius: CGFloat {
        isExpanded ? metrics.expandedCornerRadius : metrics.restingCornerRadius
    }
}
