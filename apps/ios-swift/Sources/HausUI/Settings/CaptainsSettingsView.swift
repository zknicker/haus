import SwiftUI

/// The Server's Captains, each opening its profile sheet.
struct CaptainsSettingsView: View {
    let agents: [SettingsAgent]

    @Environment(\.openCaptainProfile) private var openCaptainProfile

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                SettingsListGroup {
                    if agents.isEmpty {
                        AutomationNote("No Captains yet.")
                    }
                    ForEach(agents) { agent in
                        SettingsCaptainRow(
                            agent: agent,
                            value: agent.status,
                            showsDivider: agent.id != agents.last?.id
                        ) { openCaptainProfile?(agent.id) }
                    }
                }
            }
            .padding(.horizontal, 16)
            .padding(.top, 10)
            .padding(.bottom, 28)
        }
        .scrollIndicators(.hidden)
        .background(HausPlatformColor.canvas)
        .navigationTitle("Captains")
        .hausInlineNavigationTitle()
    }
}

/// A card row led by a Captain's squircle mark.
struct SettingsCaptainRow: View {
    let agent: SettingsAgent
    let value: String?
    let showsDivider: Bool
    let action: () -> Void

    var body: some View {
        SettingsMarkedRow(title: agent.displayName, value: value, showsDivider: showsDivider, action: action) { side in
            CaptainMark(name: agent.displayName, side: side, isWorking: agent.presence == .working) {
                AvatarView(
                    name: agent.displayName,
                    url: agent.avatarURL,
                    initials: agent.initials,
                    size: side * 2.squareRoot()
                )
            }
        }
    }
}

/// A card row led by the mark of what it opens.
struct SettingsMarkedRow<Mark: View>: View {
    let title: String
    let value: String?
    let showsDivider: Bool
    let action: () -> Void
    @ViewBuilder let mark: (_ side: CGFloat) -> Mark

    @ScaledMetric(relativeTo: .body) private var markSide: CGFloat = 24

    var body: some View {
        Button(action: action) {
            HStack(spacing: SettingsCardMetrics.iconGap) {
                mark(markSide)
                SettingsValueLayout {
                    Text(title)
                        .font(.body)
                        .foregroundStyle(HausPlatformColor.ink)
                } value: {
                    if let value {
                        Text(value)
                            .font(.body)
                            .foregroundStyle(HausPlatformColor.mutedInk)
                            .settingsRowValueText()
                    }
                }
                SettingsChevron()
                    .padding(.leading, SettingsCardMetrics.valueGap - SettingsCardMetrics.iconGap)
            }
            .padding(.vertical, 10)
            .frame(minHeight: SettingsCardMetrics.rowHeight)
            .padding(.leading, SettingsCardMetrics.leadingInset)
            .padding(.trailing, SettingsCardMetrics.trailingInset)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel([title, value].compactMap { $0 }.joined(separator: ", "))
        .overlay(alignment: .bottom) {
            if showsDivider { SettingsSeparator() }
        }
    }
}

#Preview("Captains") {
    NavigationStack {
        CaptainsSettingsView(agents: [SettingsFixtures.blippy])
    }
}
