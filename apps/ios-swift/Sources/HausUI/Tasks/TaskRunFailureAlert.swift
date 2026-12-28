import SwiftUI

/// A failed run's notice, desktop's `run-failure-alert.tsx`: what went wrong,
/// what it stopped at, and the one thing to do about it.
struct TaskRunFailureAlert: View {
    struct Checkout {
        let isRetrying: Bool
        let retry: (_ withoutRepo: Bool) -> Void
    }

    let notice: TaskRunFailureNotice
    let isExpanded: Bool
    /// Nil once a later run took over, which leaves nothing to retry.
    let checkout: Checkout?
    let onConnect: () -> Void
    let onToggleDetail: () -> Void
    let onShowStep: () -> Void

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack(alignment: .firstTextBaseline, spacing: 8) {
                HausIcon(notice.kind == .connection ? .disconnected : .alert, size: 16)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .alignmentGuide(.firstTextBaseline) { $0[.bottom] - 3 }
                VStack(alignment: .leading, spacing: 3) {
                    Text(notice.title)
                        .hausFont(.denseDetailTitle)
                        .foregroundStyle(HausPlatformColor.ink)
                    if let description = notice.description {
                        Text(description)
                            .hausFont(.denseListSubtitle)
                            .foregroundStyle(HausPlatformColor.mutedInk)
                    }
                }
                .fixedSize(horizontal: false, vertical: true)
                .accessibilityElement(children: .combine)
            }
            if isExpanded, let detail = notice.detail {
                Text(detail)
                    .font(.system(.caption, design: .monospaced))
                    .foregroundStyle(HausPlatformColor.critical)
                    .textSelection(.enabled)
                    .fixedSize(horizontal: false, vertical: true)
                    .padding(.leading, 24)
                    .transition(.opacity)
            }
            if hasActions {
                ViewThatFits(in: .horizontal) {
                    HStack(spacing: 4) { actions }
                    VStack(alignment: .trailing, spacing: 0) { actions }
                }
                .frame(maxWidth: .infinity, alignment: .trailing)
            }
        }
        .padding(12)
        .background { DenseCardSurface(cornerRadius: HausDensity.radiusLarge) }
        .frame(maxWidth: 520, alignment: .leading)
        .accessibilityElement(children: .contain)
    }

    private var hasActions: Bool {
        switch notice.kind {
        case .checkout: checkout != nil
        case .connection: true
        case .failed: notice.detail != nil || notice.failedStepID != nil
        }
    }

    @ViewBuilder
    private var actions: some View {
        switch notice.kind {
        case .checkout:
            if let checkout {
                Group {
                    Button("Start without repo") { checkout.retry(true) }
                        .buttonStyle(NoticeButtonStyle(isFilled: false))
                    Button("Retry") { checkout.retry(false) }
                        .buttonStyle(NoticeButtonStyle(isFilled: true))
                }
                .disabled(checkout.isRetrying)
            }
        case .connection:
            Button("Connect", action: onConnect)
                .buttonStyle(NoticeButtonStyle(isFilled: false))
        case .failed:
            if notice.detail != nil {
                Button(isExpanded ? "Hide" : "Show", action: onToggleDetail)
                    .buttonStyle(NoticeButtonStyle(isFilled: false))
                    .accessibilityValue(isExpanded ? "Expanded" : "Collapsed")
            } else {
                Button("Show", action: onShowStep)
                    .buttonStyle(NoticeButtonStyle(isFilled: false))
            }
        }
    }
}

/// Desktop's small ghost and secondary buttons.
private struct NoticeButtonStyle: ButtonStyle {
    let isFilled: Bool

    @ScaledMetric(relativeTo: .subheadline) private var height = HausDensity.buttonHeightSmall
    @Environment(\.isEnabled) private var isEnabled

    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .hausFont(.chromeEmphasized)
            .foregroundStyle(HausPlatformColor.ink)
            .lineLimit(1)
            .padding(.horizontal, 12)
            .frame(minHeight: height)
            .background(isFilled ? HausPlatformColor.fill : .clear, in: .haus(HausRadius.medium))
            .overlay {
                RoundedRectangle.haus(HausRadius.medium)
                    .fill(HausPlatformColor.ink.opacity(configuration.isPressed ? 0.08 : 0))
            }
            .frame(minHeight: HausDensity.hitTarget)
            .contentShape(.rect)
            .opacity(isEnabled ? 1 : 0.5)
    }
}

#Preview("Failed runs") {
    VStack(spacing: 16) {
        TaskRunFailureAlert(
            notice: TaskRunFailureNotice(
                failureKind: "checkout",
                cause: TaskRunFailureCause(message: "Haus could not open acme/app. The Haus GitHub App needs access."),
                failedStep: nil,
                machine: nil,
                modelID: nil
            ),
            isExpanded: false,
            checkout: .init(isRetrying: false, retry: { _ in }),
            onConnect: {},
            onToggleDetail: {},
            onShowStep: {}
        )
        TaskRunFailureAlert(
            notice: TaskRunFailureNotice(
                failureKind: "authentication",
                cause: nil,
                failedStep: nil,
                machine: "Mac mini",
                modelID: "claude-opus-5"
            ),
            isExpanded: false,
            checkout: nil,
            onConnect: {},
            onToggleDetail: {},
            onShowStep: {}
        )
    }
    .padding()
}
