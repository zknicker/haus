import SwiftUI

/// The dense type roles the iPhone Duo's inner display uses at regular width,
/// from the Duo visual spec. Compact iPhones keep the roles in `HausFont.swift`.
extension HausTextRole {
    static let densePageTitle = HausTextRole(size: 20, weight: .semibold, textStyle: .title3)
    static let denseDetailTitle = HausTextRole(size: 15, weight: .semibold, textStyle: .subheadline)
    static let denseCardTitle = HausTextRole(size: 14, weight: .semibold, textStyle: .subheadline)
    static let denseTaskTitle = HausTextRole(size: 16, weight: .semibold, textStyle: .subheadline)
    static let denseListTitle = HausTextRole(size: 14, weight: .medium, textStyle: .subheadline)
    static let denseListTitleUnread = HausTextRole(size: 14, weight: .semibold, textStyle: .subheadline)
    static let denseListSubtitle = HausTextRole(size: 13, weight: .regular, textStyle: .footnote)
    static let denseChatBody = HausTextRole(size: 14.5, weight: .regular, textStyle: .subheadline)
    static let denseChatAuthor = HausTextRole(size: 13.5, weight: .semibold, textStyle: .footnote)
    static let denseComposer = HausTextRole(size: 14.5, weight: .regular, textStyle: .subheadline)
    static let denseChip = HausTextRole(size: 13, weight: .medium, textStyle: .footnote)
    static let denseQuote = HausTextRole(size: 12.5, weight: .regular, textStyle: .caption)
    static let denseSectionLabel = HausTextRole(size: 12, weight: .semibold, textStyle: .caption)
    static let denseMetadata = HausTextRole(size: 12, weight: .regular, textStyle: .caption)
}

/// The dense sizes and spacing for the Duo's inner display, at the default
/// text size. Scale the ones that hold text with `@ScaledMetric`.
enum HausDensity {
    static let headerBand: CGFloat = 48
    static let listInset: CGFloat = 16
    static let rowOneLine: CGFloat = 40
    static let rowTwoLine: CGFloat = 50
    static let hitTarget: CGFloat = 44

    static let railWidth: CGFloat = 52
    static let railPitch: CGFloat = 42
    static let railAvatar: CGFloat = 28
    static let railGlyph: CGFloat = 17
    static let railSelection: CGFloat = 36

    static let messageAvatar: CGFloat = 24
    static let messageGroupGap: CGFloat = 14
    static let messageBodyGap: CGFloat = 2
    static let quoteHeight: CGFloat = 20
    static let listAvatar: CGFloat = 24
    static let headerAvatar: CGFloat = 20
    static let captainShelfAvatar: CGFloat = 40

    static let composerHeight: CGFloat = 44
    static let composerActionRow: CGFloat = 34
    static let composerOpacity: Double = 0.96
    static let transcriptScrim: CGFloat = 28
    static let chipHeight: CGFloat = 30
    static let sendButton: CGFloat = 28
    static let searchField: CGFloat = 36

    static let radiusSmall: CGFloat = 10
    static let radiusLarge: CGFloat = 16
    static let selectionFillLight: Double = 0.07
    static let selectionFillDark: Double = 0.12
}
