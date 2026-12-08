import SwiftUI

/// A Captain working now: its mark with the working badge, its name, and the
/// step it is on in the accent.
struct ActivityNowRow: View {
    let entry: ActivityNowPresentation

    @Environment(\.isDenseList) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar

    var body: some View {
        Group {
            if isDense {
                DenseListRow(title: entry.captain.name) {
                    CaptainFaceMark(captain: entry.captain, side: denseMark, isWorking: true)
                } subtitle: {
                    Text(entry.step).foregroundStyle(HausPlatformColor.accentInk)
                }
            } else {
                regularRow
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var regularRow: some View {
        HStack(alignment: .top, spacing: 0) {
            CaptainFaceMark(captain: entry.captain, side: ListLead.markSide, isWorking: true).listLeadSlot()
            VStack(alignment: .leading, spacing: 3) {
                Text(entry.captain.name)
                    .hausFont(.reading)
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(1)
                Text(entry.step)
                    .hausFont(.chrome)
                    .foregroundStyle(HausPlatformColor.accentInk)
                    .lineLimit(1)
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 8)
        .contentShape(.rect)
    }
}

/// One settled turn: the Captain, what woke it, then how it ended, where,
/// and when. A failed turn says so in the critical ink.
struct ActivityTurnRow: View {
    let turn: ActivityTurnPresentation

    @Environment(\.isDenseList) private var isDense
    @ScaledMetric(relativeTo: .subheadline) private var denseMark = HausDensity.listAvatar

    var body: some View {
        Group {
            if isDense {
                DenseListRow(title: turn.captain.name) {
                    CaptainFaceMark(captain: turn.captain, side: denseMark)
                } subtitle: {
                    Text(turn.title ?? outcomeLine)
                } trailing: {
                    DenseListTrailing(time: time, isUnread: false)
                }
            } else {
                regularRow
            }
        }
        .accessibilityElement(children: .combine)
    }

    private var regularRow: some View {
        HStack(alignment: .top, spacing: 0) {
            CaptainFaceMark(captain: turn.captain, side: ListLead.markSide).listLeadSlot()
            VStack(alignment: .leading, spacing: 3) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(turn.captain.name)
                        .hausFont(.reading)
                        .foregroundStyle(HausPlatformColor.ink)
                        .lineLimit(1)
                    Spacer(minLength: 0)
                    Text(time)
                        .hausFont(.metadata)
                        .monospacedDigit()
                        .foregroundStyle(HausPlatformColor.faintInk)
                }
                if let title = turn.title {
                    Text(title)
                        .hausFont(.chrome)
                        .foregroundStyle(HausPlatformColor.ink)
                        .lineLimit(2)
                }
                Text(outcomeLine)
                    .hausFont(.metadata)
                    .foregroundStyle(turn.turn.status == .failed ? HausPlatformColor.critical : HausPlatformColor.mutedInk)
                    .lineLimit(1)
            }
        }
        .padding(.vertical, 8)
        .contentShape(.rect)
    }

    private var outcomeLine: String {
        [turn.outcome, turn.place].compactMap(\.self).joined(separator: " · ")
    }

    private var time: String {
        turn.turn.startedAt.formatted(date: .omitted, time: .shortened)
    }
}
