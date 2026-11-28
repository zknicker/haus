import SwiftUI

extension View {
    /// Home's header. Leading the list column under stock bars it is the Haus
    /// ghost, as the desktop sidebar leads with it, and no title; elsewhere it
    /// is Home's screen title.
    @ViewBuilder
    func homeHeader(leadsColumn: Bool, tempo: HausGhostTempo) -> some View {
        #if os(iOS)
        if leadsColumn {
            navigationTitle("")
                .navigationBarTitleDisplayMode(.inline)
                .toolbar {
                    ToolbarItem(placement: .topBarLeading) {
                        HausGhost(fill: .iridescent, animated: true, tempo: tempo, size: 22)
                            .accessibilityElement()
                            .accessibilityLabel("Home")
                            .accessibilityAddTraits(.isHeader)
                    }
                    .sharedBackgroundVisibility(.hidden)
                }
        } else {
            hausScreenTitle("Home")
        }
        #else
        hausScreenTitle("Home")
        #endif
    }
}

/// The Captains label over Home's grid in the list column, with New Captain
/// at its end, as the desktop sidebar's Captains section carries it.
struct CaptainsSectionLabel: View {
    let onNewCaptain: (() -> Void)?

    var body: some View {
        HStack(spacing: 8) {
            SectionCountLabel("Captains")
            Spacer(minLength: 0)
            if let onNewCaptain {
                Button("New Captain", systemImage: "plus", action: onNewCaptain)
                    .labelStyle(.iconOnly)
                    .font(.body.weight(.medium))
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .buttonStyle(.borderless)
            }
        }
    }
}
