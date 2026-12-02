import Charts
import SwiftUI

/// A chart the asker attached as an image, shown the way a chat shows an
/// image attachment: a white plate with the chart on it and the file name
/// beneath. The fixture draws the chart; a real Decision carries the image.
struct DecisionChartImage: View {
    let fileName: String
    let series: [Double]

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Chart(Array(series.enumerated()), id: \.offset) { index, value in
                AreaMark(x: .value("Day", index), y: .value("Spend", value))
                    .foregroundStyle(Color.red.opacity(0.12))
                LineMark(x: .value("Day", index), y: .value("Spend", value))
                    .foregroundStyle(Color.red)
                    .lineStyle(StrokeStyle(lineWidth: 2))
            }
            .chartXAxis {
                AxisMarks(values: .automatic(desiredCount: 6)) { _ in
                    AxisGridLine().foregroundStyle(Color.black.opacity(0.08))
                }
            }
            .chartYAxis {
                AxisMarks(position: .leading) { _ in
                    AxisGridLine().foregroundStyle(Color.black.opacity(0.08))
                    AxisValueLabel().foregroundStyle(Color.black.opacity(0.5))
                }
            }
            .environment(\.colorScheme, .light)
            .padding(14)
            .frame(height: 170)
            .background(Color.white, in: .rect(cornerRadius: HausDensity.radiusLarge, style: .continuous))
            .overlay {
                RoundedRectangle(cornerRadius: HausDensity.radiusLarge, style: .continuous)
                    .strokeBorder(HausPlatformColor.hairline)
            }
            Label(fileName, systemImage: "photo")
                .hausFont(.denseMetadata)
                .foregroundStyle(HausPlatformColor.mutedInk)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("Chart image, \(fileName)")
    }
}
