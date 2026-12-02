import SwiftUI

/// One open Decision in the Inbox: the asker's squircle face, the question,
/// then where it was asked and when, with its due label when it has one.
struct DecisionRow: View {
    let decision: DecisionPresentation
    let face: Image?
    let now: Date

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            DecisionFace(author: decision.author, face: face, side: 36)
            VStack(alignment: .leading, spacing: 3) {
                Text(decision.question)
                    .hausFont(.denseDetailTitle)
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(2)
                    .multilineTextAlignment(.leading)
                HStack(spacing: 6) {
                    Text("\(decision.source) · \(HausCompactRelativeTime.label(for: decision.createdAt, now: now))")
                        .hausFont(.denseListSubtitle)
                        .foregroundStyle(HausPlatformColor.mutedInk)
                        .lineLimit(1)
                    if let due = decision.due {
                        DecisionDueChip(due: due)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.vertical, 10)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }
}

/// A Decision's due label: caution while it is ahead, critical once past.
struct DecisionDueChip: View {
    let due: DecisionDue

    var body: some View {
        Text(due.label)
            .hausFont(.denseBadge)
            .foregroundStyle(tint)
            .padding(.horizontal, 7)
            .frame(height: 20)
            .background(tint.opacity(0.15), in: .capsule)
    }

    private var tint: Color {
        due.isPast ? HausPlatformColor.critical : HausPlatformColor.caution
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
