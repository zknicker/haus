import SwiftUI

/// A working Captain's three dots hopping in a wave, after desktop's
/// `WorkingDots` (`components/ui/working-dots.tsx`): each dot rises 60% of
/// its size and grows to 120% over the first 22% of a 1.4 s cycle, back down
/// by half way, 160 ms after the one before it. Reduce Motion holds them
/// still.
struct WorkingDots: View {
    @ScaledMetric(relativeTo: .subheadline) private var dot: CGFloat = 4
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        TimelineView(.animation(paused: reduceMotion)) { context in
            HStack(spacing: dot * 0.6) {
                ForEach(0..<3, id: \.self) { index in
                    let lift = reduceMotion ? 0 : Self.lift(at: context.date.timeIntervalSinceReferenceDate - Double(index) * Self.stagger)
                    Circle()
                        .frame(width: dot, height: dot)
                        .scaleEffect(1 + 0.2 * lift)
                        .offset(y: -0.6 * dot * lift)
                }
            }
            .frame(height: dot * 2.5)
        }
        .foregroundStyle(HausPlatformColor.mutedInk)
        .accessibilityElement()
        .accessibilityLabel("Working")
    }

    static let period = 1.4
    static let stagger = 0.16

    /// How far up a dot is at `time`, 0 resting and 1 at the top of its hop.
    static func lift(at time: TimeInterval) -> Double {
        let phase = time.truncatingRemainder(dividingBy: period) / period
        let progress = phase < 0 ? phase + 1 : phase
        let rise = 0.22
        let land = 0.5
        let linear = progress < rise ? progress / rise : progress < land ? (land - progress) / (land - rise) : 0
        return linear * linear * (3 - 2 * linear)
    }
}
