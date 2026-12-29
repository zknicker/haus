import SwiftUI

/// The dense type roles the iPhone Duo's inner display uses at regular width,
/// from the Duo visual spec. Compact iPhones keep the roles in `HausFont.swift`.
extension HausTextRole {
    static let densePageTitle = HausTextRole(size: 20, weight: .semibold, textStyle: .title3)
    static let denseDetailTitle = HausTextRole(size: 15, weight: .semibold, textStyle: .subheadline)
    static let denseTaskTitle = HausTextRole(size: 16, weight: .semibold, textStyle: .subheadline)
    static let denseListTitle = HausTextRole(size: HausDesignTokens.textBase, weight: .medium, textStyle: .subheadline)
    static let denseListSubtitle = HausTextRole(size: HausDesignTokens.textSM, weight: .regular, textStyle: .footnote)
    static let denseChatBody = HausTextRole(size: 14.5, weight: .regular, textStyle: .subheadline)
    static let denseChatAuthor = HausTextRole(size: 13.5, weight: .semibold, textStyle: .footnote)
    static let denseComposer = HausTextRole(size: 14.5, weight: .regular, textStyle: .subheadline)
    static let denseChip = HausTextRole(size: HausDesignTokens.textSM, weight: .medium, textStyle: .footnote)
    static let denseQuote = HausTextRole(size: 12.5, weight: .regular, textStyle: .caption)
    static let denseSectionLabel = HausTextRole(size: HausDesignTokens.textXS, weight: .semibold, textStyle: .caption)
    static let denseMetadata = HausTextRole(size: HausDesignTokens.textXS, weight: .regular, textStyle: .caption)
}

/// Desktop's type roles at its exact sizes, for the dense regular width.
extension HausTextRole {
    static let denseReading = HausTextRole(size: HausDesignTokens.textBase, weight: .regular, textStyle: .subheadline)
    static let denseChrome = HausTextRole(size: HausDesignTokens.textSM, weight: .regular, textStyle: .footnote)
    static let denseChromeEmphasized = HausTextRole(size: HausDesignTokens.textSM, weight: .medium, textStyle: .footnote)
    static let denseMetadataRole = HausTextRole(size: HausDesignTokens.textXS, weight: .regular, textStyle: .caption)
}

/// The dense sizes and spacing for the Duo's inner display, at the default
/// text size. Scale the ones that hold text with `@ScaledMetric`.
enum HausDensity {
    static let headerBand: CGFloat = 48
    static let listInset: CGFloat = 16
    static let rowOneLine: CGFloat = 32
    static let rowTwoLine: CGFloat = 50
    static let hitTarget: CGFloat = 44

    static let railWidth: CGFloat = 52
    static let railPitch: CGFloat = 42
    static let railAvatar: CGFloat = 28
    static let railGlyph: CGFloat = 17
    static let railSelection: CGFloat = 36

    static let listAvatar: CGFloat = 24
    static let headerAvatar: CGFloat = 20

    static let composerHeight: CGFloat = 44
    static let composerActionRow: CGFloat = 34
    static let composerOpacity: Double = 0.96
    static let transcriptScrim: CGFloat = 28
    static let chipHeight: CGFloat = 30
    static let sendButton: CGFloat = 28
    static let searchField: CGFloat = 36
    /// Centers Search's field on the line the other lists' titles sit on.
    static let searchFieldTop: CGFloat = 30

    /// Desktop's `md` and `sm` button heights. A dense button draws at one
    /// inside a `hitTarget` content shape.
    static let buttonHeight = HausDesignTokens.buttonHeightMD
    static let buttonHeightSmall = HausDesignTokens.buttonHeightSM

    static let radiusSmall: CGFloat = 10
    static let radiusLarge: CGFloat = 16
    static let selectionFillLight: Double = 0.07
    static let selectionFillDark: Double = 0.12
}

/// The list column's dense geometry, after the desktop sidebar
/// (`apps/website/src/features/capy-shell`): 32 pt one-line rows touching one
/// another, 12 pt in from the column with their mark 4 pt inside the
/// selection fill, so marks and section labels start 16 pt in; a 24 pt mark
/// 12 pt from its label; 18 pt between sections.
extension HausDensity {
    static let rowInset: CGFloat = 12
    static let rowPadding: CGFloat = 4
    static let rowVerticalPadding: CGFloat = 4
    static let rowGap: CGFloat = 0
    static let leadGap: CGFloat = 12
    static let titleGap: CGFloat = 2
    static let sectionTop: CGFloat = 18
    static let firstSectionTop: CGFloat = 8
    static let sectionLabelHeight: CGFloat = 28
    static let sectionLabelGap: CGFloat = 4
    static let selectionRadius: CGFloat = 12
    static let unreadDot: CGFloat = 6
    static let unreadSlot: CGFloat = 16
    static let taskDisc: CGFloat = 18
    static let metaAvatar: CGFloat = 16
    static let chipPadding: CGFloat = 10
    static let chipGap: CGFloat = 6
    static let chipFade: CGFloat = 16
    static let headerButton: CGFloat = 32
    static let headerGlyph: CGFloat = 17
    static let homeGhost: CGFloat = 21
    static let emptyGhost: CGFloat = 28

    static let railGroupGap: CGFloat = 8
    static let railDivider: CGFloat = 20
    static let railActivityDot: CGFloat = 7
    /// How far the system's bar sits below the top of the Duo's inner display,
    /// so the rail's compose centers on the same line as the bars' items.
    static let railBandTop: CGFloat = 23
}

extension EnvironmentValues {
    /// True in a split's list column under stock bars, the Duo's inner
    /// display, where lists draw at the dense scale.
    public var isDenseList: Bool {
        isListColumn && shellChrome == .stock
    }
}

extension HausTextRole {
    /// The desktop sidebar's row label and section label: 14 pt, medium for an
    /// unread or selected row and for a section's name.
    static let denseRowLabel = HausTextRole(size: HausDesignTokens.textBase, weight: .regular, textStyle: .subheadline)
    static let denseRowLabelEmphasized = HausTextRole(size: HausDesignTokens.textBase, weight: .medium, textStyle: .subheadline)
    static let denseChipSelected = HausTextRole(size: HausDesignTokens.textSM, weight: .semibold, textStyle: .footnote)
    static let denseSearchField = HausTextRole(size: HausDesignTokens.textBase, weight: .regular, textStyle: .subheadline)
}

extension HausTextRole {
    static let denseQuoteAuthor = HausTextRole(size: 12.5, weight: .medium, textStyle: .caption)
    static let denseStatus = HausTextRole(size: 13.5, weight: .medium, textStyle: .footnote)
    static let densePrompt = HausTextRole(size: 15, weight: .regular, textStyle: .subheadline)
    static let denseBadge = HausTextRole(size: HausDesignTokens.textXS, weight: .medium, textStyle: .caption)
}

/// The detail side's dense geometry: conversations, the composer, the Task
/// pane and New Task.
extension HausDensity {
    static let continuationWindow: TimeInterval = 3 * 60
    static let taskCardHeight: CGFloat = 44
    static let attachmentCardHeight: CGFloat = 46
    static let attachmentTile: CGFloat = 28
    static let composerSideMargin: CGFloat = 12
    static let pickerMaxHeight: CGFloat = 180
    static let pickerOpacity: Double = 1
    static let taskTabStrip: CGFloat = 32
    static let taskActivityRow: CGFloat = 42
    static let promptMinHeight: CGFloat = 112
}

extension EnvironmentValues {
    /// True at regular width, the Duo's inner display: conversations, the
    /// composer, the Task pane and New Task draw at the dense scale.
    public var isDenseDetail: Bool {
        horizontalSizeClass == .regular
    }
}
