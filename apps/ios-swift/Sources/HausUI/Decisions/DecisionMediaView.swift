import Charts
import SwiftUI

/// A decision's media: product thumbnails to choose between, or a small bar
/// chart.
struct DecisionMediaView: View {
    let media: DecisionMedia

    var body: some View {
        switch media {
        case let .designs(designs):
            HStack(spacing: 10) {
                ForEach(Array(designs.enumerated()), id: \.offset) { index, design in
                    DecisionDesignThumbnail(letter: Character(UnicodeScalar(65 + index) ?? "A"), design: design)
                }
            }
        case let .bars(title, bars):
            DecisionBarChart(title: title, bars: bars)
        case let .chartImage(fileName, series):
            DecisionChartImage(fileName: fileName, series: series)
        }
    }
}

/// A product shot stand-in: the garment in its color on a soft ground, with
/// its letter and name below.
private struct DecisionDesignThumbnail: View {
    let letter: Character
    let design: DecisionDesign

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            ZStack {
                LinearGradient(
                    colors: [HausPlatformColor.fill, HausPlatformColor.strongFill],
                    startPoint: .top,
                    endPoint: .bottom
                )
                Image(systemName: "tshirt.fill")
                    .font(.system(size: 52, weight: .regular))
                    .foregroundStyle(Color(hex: design.color).gradient)
                    .shadow(color: .black.opacity(0.18), radius: 6, y: 4)
            }
            .frame(width: 124, height: 124)
            .clipShape(.rect(cornerRadius: HausDensity.radiusLarge, style: .continuous))
            Text("\(String(letter)) · \(design.name)")
                .hausFont(.denseChip)
                .foregroundStyle(HausPlatformColor.mutedInk)
        }
        .accessibilityElement(children: .combine)
    }
}

private struct DecisionBarChart: View {
    let title: String
    let bars: [DecisionBar]

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text(title)
                .hausFont(.denseSectionLabel)
                .foregroundStyle(HausPlatformColor.mutedInk)
            ForEach(bars, id: \.label) { bar in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(bar.label).foregroundStyle(HausPlatformColor.ink)
                        Spacer(minLength: 8)
                        Text(bar.value.formatted(.number.precision(.fractionLength(1)))).monospacedDigit()
                            .foregroundStyle(HausPlatformColor.mutedInk)
                    }
                    .hausFont(.denseListSubtitle)
                    Chart {
                        BarMark(xStart: .value("Start", 0), xEnd: .value("ROAS", bar.value), y: .value("Campaign", bar.label))
                            .foregroundStyle(HausPlatformColor.accent.gradient)
                            .clipShape(.capsule)
                    }
                    .chartXScale(domain: 0...(bars.map(\.value).max() ?? 1))
                    .chartXAxis(.hidden)
                    .chartYAxis(.hidden)
                    .frame(height: 6)
                    .background(HausPlatformColor.fill, in: .capsule)
                }
            }
        }
        .padding(14)
        .background(HausPlatformColor.card, in: .rect(cornerRadius: HausDensity.radiusLarge, style: .continuous))
        .overlay {
            RoundedRectangle(cornerRadius: HausDensity.radiusLarge, style: .continuous)
                .strokeBorder(HausPlatformColor.hairline)
        }
    }
}

private extension Color {
    init(hex: UInt32) {
        self.init(
            red: Double((hex >> 16) & 0xFF) / 255,
            green: Double((hex >> 8) & 0xFF) / 255,
            blue: Double(hex & 0xFF) / 255
        )
    }
}
