import SwiftUI

/// Stop in a composer's send slot while what it sends to is working, desktop's
/// `composer-send-action.ts`: an empty draft offers Stop, a draft still sends.
public struct ComposerStop {
    public let isStopping: Bool
    public let onStop: () -> Void

    public init(isStopping: Bool, onStop: @escaping () -> Void) {
        self.isStopping = isStopping
        self.onStop = onStop
    }
}

/// What the composer's trailing circle does now.
enum ComposerSendAction: Equatable {
    case send
    case stop
    case stopping

    init(hasPayload: Bool, stop: ComposerStop?) {
        if stop?.isStopping == true {
            self = .stopping
        } else {
            self = stop != nil && !hasPayload ? .stop : .send
        }
    }
}

/// The send circle's Stop: the ink circle with a rounded square, dimmed while
/// the stop is on its way.
struct ComposerStopButton: View {
    let isStopping: Bool
    let action: () -> Void

    @ScaledMetric(relativeTo: .body) private var diameter: CGFloat = 36
    @ScaledMetric(relativeTo: .subheadline) private var denseDiameter = HausDensity.sendButton
    @ScaledMetric(relativeTo: .subheadline) private var denseHitWidth = HausDensity.composerHeight - 8
    @ScaledMetric(relativeTo: .subheadline) private var denseHitHeight = HausDensity.composerHeight
    @Environment(\.isDenseDetail) private var isDense

    var body: some View {
        let size = isDense ? denseDiameter : diameter
        Button(action: action) {
            Circle()
                .fill(HausTone.ink.color)
                .frame(width: size, height: size)
                .overlay {
                    RoundedRectangle(cornerRadius: size * 0.08)
                        .fill(HausTone.canvas.color)
                        .frame(width: size * 0.32, height: size * 0.32)
                }
                .opacity(isStopping ? 0.45 : 1)
                .frame(width: isDense ? denseHitWidth : nil, height: isDense ? denseHitHeight : nil)
                .contentShape(isDense ? AnyShape(.rect) : AnyShape(.circle))
        }
        .buttonStyle(.pressable)
        .disabled(isStopping)
        .animation(.easeOut(duration: 0.16), value: isStopping)
        .accessibilityLabel(isStopping ? "Stopping" : "Stop")
    }
}
