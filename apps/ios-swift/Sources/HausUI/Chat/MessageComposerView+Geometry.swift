import SwiftUI

/// The composer's shape: which metrics it draws with, when it is the pill or
/// the card, and how wide its one-line field is.
extension MessageComposerView {
    /// The air under the card. A focused field has it and an empty resting pill
    /// does not, so it comes and goes with the keyboard and counts as part of it.
    static var typingGap: CGFloat { 8 }

    /// A media card borrows the keyboard, so the field keeps its typing shape until it returns.
    var holdsTypingLayout: Bool {
        isTextFocused || interaction.portalFreeze.restoresTextFocus
    }

    var metrics: ComposerMetrics { .of(isDense: isDense) }

    var controlHeight: CGFloat { isDense ? denseControlHeight : controlDiameter }

    var sendWidth: CGFloat { isDense ? denseControlWidth : controlDiameter }

    var compactFieldHeightLimit: CGFloat { isDense ? denseFieldHeightLimit : regularFieldHeightLimit }

    /// The height the transcript keeps clear: the pill, or beside a Task or
    /// over a reply the two-tier card with one line, so neither the chip nor
    /// the reply ever covers the newest row.
    var restingHeight: CGFloat {
        guard holdsCard else { return controlHeight + metrics.verticalInset * 2 }
        let reply = inlineReply == nil ? 0 : replyHeight + 10
        return metrics.expandedTextTopInset
            + reply
            + ComposerControlLayout.expandedTopHeight(forFieldHeight: compactFieldHeightLimit)
            + metrics.rowSpacing
            + controlHeight
            + metrics.verticalInset
    }

    /// The card holds its two tiers while a Task chip takes the bottom one at
    /// regular width, or while a reply leads it, as the desktop composer
    /// carries its reply inside the input.
    private var holdsCard: Bool {
        (isDense && taskChip != nil) || inlineReply != nil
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
            isFocused: holdsTypingLayout || isReissuingFocus,
            draftFitsOneLine: draftFitsOneLine,
            hasAttachments: !interaction.attachments.isEmpty,
            isPreparingAttachment: interaction.isPreparingAttachment
        ) || holdsCard
    }

    var collapsesDraft: Bool { !isExpanded && !draftFitsOneLine && !text.isEmpty }

    /// A true capsule at rest, half the pill's own scaled height, and desktop's ×5 squircle
    /// once it expands.
    var surfaceCornerRadius: CGFloat {
        isExpanded ? metrics.expandedCornerRadius : (controlHeight + metrics.verticalInset * 2) / 2
    }
}
