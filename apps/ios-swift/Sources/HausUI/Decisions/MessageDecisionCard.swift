import HausModels
import SwiftUI

/// A Decision in its conversation: one quiet card with the bold question,
/// the evidence, the asker's media, and lettered one-line options, then who
/// it is for and when it is due, and under it who the asker is waiting for.
/// Only the addressee's rows are buttons, with "Something else" for an
/// answer in their own words. A closed Decision is one compact line.
struct MessageDecisionCard<Media: View>: View {
    let card: DecisionCardPresentation
    @ViewBuilder let media: () -> Media

    @State private var sending: Int?
    @State private var failed = false

    var body: some View {
        if let outcome = card.outcome {
            closed(outcome)
        } else {
            VStack(alignment: .leading, spacing: 6) {
                openCard
                waiting
            }
            .padding(.top, 6)
            .frame(maxWidth: 520, alignment: .leading)
        }
    }

    private var isAddressee: Bool {
        card.state == .open(isAddressee: true)
    }

    private var openCard: some View {
        VStack(alignment: .leading, spacing: 8) {
            VStack(alignment: .leading, spacing: 3) {
                Text(card.question)
                    .hausFont(.denseDetailTitle)
                    .foregroundStyle(HausPlatformColor.ink)
                    .fixedSize(horizontal: false, vertical: true)
                Text(card.evidence)
                    .hausFont(.denseListSubtitle)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .fixedSize(horizontal: false, vertical: true)
            }
            media()
            VStack(alignment: .leading, spacing: 0) {
                ForEach(Array(card.options.enumerated()), id: \.offset) { index, option in
                    optionRow(index: index, label: option)
                }
                if isAddressee {
                    somethingElse
                }
            }
            footer
        }
        .padding(12)
        .background { DenseCardSurface(cornerRadius: HausDensity.radiusLarge) }
        .accessibilityElement(children: .contain)
        .accessibilityLabel("Decision for \(card.addresseeName)")
    }

    @ViewBuilder
    private func optionRow(index: Int, label: String) -> some View {
        let row = DecisionLetterRow(
            index: index,
            label: label,
            isRecommended: index == card.recommendedIndex,
            isSending: sending == index
        )
        if isAddressee {
            Button { send(index) } label: { row }
                .buttonStyle(.pressableRow(cornerRadius: HausDensity.radiusSmall))
                .disabled(sending != nil)
                .accessibilityHint(index == card.recommendedIndex ? "Recommended" : "")
        } else {
            row
        }
    }

    private var somethingElse: some View {
        Button { DecisionCardActions.openDecision?(card.decisionID) } label: {
            DecisionLetterRow(index: card.options.count, label: "Something else", isMuted: true)
        }
        .buttonStyle(.pressableRow(cornerRadius: HausDensity.radiusSmall))
        .disabled(sending != nil)
    }

    private var footer: some View {
        HStack(spacing: 5) {
            Text("For \(card.addresseeName)")
            if let due = card.due {
                Text("·").accessibilityHidden(true)
                Text(due.label)
                    .foregroundStyle(due.isPast ? HausPlatformColor.critical : HausPlatformColor.mutedInk)
            }
        }
        .hausFont(.denseMetadata)
        .foregroundStyle(HausPlatformColor.mutedInk)
    }

    private var waiting: some View {
        HStack(spacing: 6) {
            MessageAuthorAvatar(author: card.asker, size: 16, showsPresence: false)
            Text(failed ? "Not sent. Try again." : isAddressee ? "Waiting for your answer" : "Waiting for \(card.addresseeName)")
                .hausFont(.denseListSubtitle)
                .foregroundStyle(failed ? HausPlatformColor.critical : HausPlatformColor.mutedInk)
        }
        .padding(.leading, 2)
    }

    private func closed(_ outcome: String) -> some View {
        HStack(alignment: .firstTextBaseline, spacing: 8) {
            Image(systemName: closedSymbol)
                .font(.system(size: 13, weight: .medium))
                .foregroundStyle(HausPlatformColor.mutedInk)
            VStack(alignment: .leading, spacing: 2) {
                Text(card.question)
                    .hausFont(.denseListTitle)
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(1)
                Text(outcome)
                    .hausFont(.denseListSubtitle)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .lineLimit(2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
        .padding(.horizontal, 12)
        .padding(.vertical, 10)
        .background(HausPlatformColor.fill, in: .rect(cornerRadius: HausDensity.radiusLarge, style: .continuous))
        .frame(maxWidth: 520, alignment: .leading)
        .padding(.top, 6)
        .accessibilityElement(children: .combine)
    }

    private var closedSymbol: String {
        switch card.state {
        case .answered: "checkmark.circle"
        case .withdrawn: "arrow.uturn.backward"
        case .open, .closed: "xmark"
        }
    }

    private func send(_ index: Int) {
        guard sending == nil, let answer = DecisionCardActions.answer else { return }
        sending = index
        failed = false
        Task {
            let sent = await answer(card.decisionID, .option(index))
            sending = nil
            failed = !sent
        }
    }
}

/// One lettered option: the letter in a small square, then the label on one
/// line. The recommendation's letter is accent-tinted and its label medium.
struct DecisionLetterRow: View {
    let index: Int
    let label: String
    var isRecommended = false
    var isMuted = false
    var isSending = false

    var body: some View {
        HStack(spacing: 10) {
            Group {
                if isSending {
                    ProgressView().controlSize(.mini)
                } else {
                    Text(Self.letter(index))
                        .hausFont(.denseBadge)
                        .foregroundStyle(isRecommended ? HausPlatformColor.accent : HausPlatformColor.mutedInk)
                }
            }
            .frame(width: 20, height: 20)
            .background {
                let shape = RoundedRectangle(cornerRadius: 5, style: .continuous)
                if isRecommended {
                    shape.fill(HausPlatformColor.accent.opacity(0.14))
                } else {
                    shape.strokeBorder(HausPlatformColor.hairline)
                }
            }
            Text(label)
                .hausFont(isRecommended ? .denseRowLabelEmphasized : .denseRowLabel)
                .foregroundStyle(isMuted ? HausPlatformColor.mutedInk : HausPlatformColor.ink)
                .lineLimit(1)
            Spacer(minLength: 0)
        }
        .padding(.horizontal, 4)
        .frame(minHeight: 34)
        .contentShape(.rect)
        .accessibilityElement(children: .combine)
    }

    static func letter(_ index: Int) -> String {
        String(UnicodeScalar(UInt8(65 + index)))
    }
}
