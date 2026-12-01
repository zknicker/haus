import SwiftUI

/// One open decision in the queue: the Captain's squircle face, who asks,
/// the priority and age on that line, the question in bold, and one muted
/// line of evidence.
struct DecisionRow: View {
    let decision: DecisionPresentation
    let face: Image?
    let now: Date

    var body: some View {
        HStack(alignment: .top, spacing: HausDensity.leadGap) {
            DecisionFace(author: decision.author, face: face, side: 28)
                .padding(.top, 1)
            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 6) {
                    Text(decision.author.label)
                        .hausFont(.denseQuoteAuthor)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                    Spacer(minLength: 4)
                    DecisionPriorityGlyph(priority: decision.priority)
                    Text(HausCompactRelativeTime.label(for: decision.createdAt, now: now))
                        .hausFont(.denseMetadata)
                        .foregroundStyle(HausPlatformColor.faintInk)
                        .monospacedDigit()
                }
                Text(decision.question)
                    .hausFont(.denseListTitleUnread)
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(2)
                if let line = decision.evidence.first {
                    Text(line)
                        .hausFont(.denseListSubtitle)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .lineLimit(1)
                }
            }
        }
        .padding(.vertical, 8)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

/// A Captain's squircle face; a crew's carries a small crew badge.
struct DecisionFace: View {
    let author: DecisionAuthor
    let face: Image?
    let side: CGFloat

    var body: some View {
        CaptainMark(name: author.label, side: side) {
            if let face {
                face.resizable().scaledToFill()
            } else {
                CaptainMonogram(
                    initial: CaptainMonogram.initial(of: author.captainName),
                    tint: CaptainTint.color(for: author.captainID),
                    fontSize: side * 0.46
                )
            }
        }
        .overlay(alignment: .bottomTrailing) {
            if author.isCrew {
                Image(systemName: "person.2.fill")
                    .font(.system(size: side * 0.26, weight: .semibold))
                    .foregroundStyle(HausPlatformColor.ink)
                    .frame(width: side * 0.5, height: side * 0.5)
                    .background(HausPlatformColor.canvas, in: .circle)
                    .offset(x: side * 0.16, y: side * 0.16)
            }
        }
    }
}

/// Linear's priority marks: an orange square for urgent, signal bars below.
struct DecisionPriorityGlyph: View {
    let priority: DecisionPriority

    var body: some View {
        Group {
            switch priority {
            case .urgent:
                Image(systemName: "exclamationmark.square.fill")
                    .foregroundStyle(HausPlatformColor.caution)
            case .high:
                Image(systemName: "cellularbars", variableValue: 1)
                    .foregroundStyle(HausPlatformColor.mutedInk)
            case .normal:
                Image(systemName: "cellularbars", variableValue: 0.5)
                    .foregroundStyle(HausPlatformColor.faintInk)
            }
        }
        .font(.system(size: 11, weight: .semibold))
        .accessibilityLabel(label)
    }

    private var label: String {
        switch priority {
        case .urgent: "Urgent"
        case .high: "High priority"
        case .normal: "Normal priority"
        }
    }
}
