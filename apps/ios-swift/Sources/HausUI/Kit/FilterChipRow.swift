import SwiftUI

/// A horizontally scrolling row of ``FilterChip``s, inset to the page margin.
/// The row ends at the safe area: a scroll view draws its content past its
/// own edges, and on the Duo's outer display that ran the chips under the
/// status column and tab bar in the rail. Under stock bars the trailing edge
/// fades over 16 pt, so a chip running out of room never stops mid-letter.
struct FilterChipRow<Content: View>: View {
    private let inset: CGFloat
    @ViewBuilder private let content: () -> Content

    @Environment(\.isDenseList) private var isDenseList
    @Environment(\.shellChrome) private var shellChrome

    init(inset: CGFloat = 20, @ViewBuilder content: @escaping () -> Content) {
        self.inset = inset
        self.content = content
    }

    var body: some View {
        ZStack {
            ScrollView(.horizontal) {
                HStack(spacing: isDenseList ? HausDensity.chipGap : 8) {
                    content()
                }
            }
            .scrollIndicators(.hidden)
            .scrollBounceBehavior(.basedOnSize, axes: .horizontal)
            .contentMargins(.horizontal, isDenseList ? HausDensity.listInset : inset, for: .scrollContent)
        }
        .clipped()
        .mask {
            if shellChrome == .stock {
                HStack(spacing: 0) {
                    Color.black
                    LinearGradient(colors: [.black, .clear], startPoint: .leading, endPoint: .trailing)
                        .frame(width: HausDensity.chipFade)
                }
            } else {
                Color.black
            }
        }
    }
}
