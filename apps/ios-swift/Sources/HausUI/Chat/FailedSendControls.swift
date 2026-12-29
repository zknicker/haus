import SwiftUI

/// What Add and send, Try Again and Delete do for a failed row. Rows live in hosted cells
/// with no environment, so the App installs these once at its root, the way
/// it installs `InAppReferenceRoutes`. Nothing installed (previews) means the
/// actions do nothing.
@MainActor
public enum FailedSendRoutes {
    public static var addAndSend: ((_ messageID: String) -> Void)?
    public static var retry: ((_ messageID: String) -> Void)?
    public static var delete: ((_ messageID: String) -> Void)?
}

/// The caption under the viewer's own row once its send failed, with Server's
/// reason under it when it refused the send. A send in flight draws nothing:
/// the row looks exactly like the durable row that will replace it, as on the
/// web, so confirmation changes no pixels.
struct NotSentCaption: View {
    var refusal: String?

    var body: some View {
        VStack(alignment: .trailing, spacing: 2) {
            Text("Not sent")
                .font(.caption.weight(.medium))
                .foregroundStyle(.red)
                .accessibilityHidden(true)
            if let refusal {
                Text(refusal)
                    .font(.caption)
                    .foregroundStyle(HausPlatformColor.mutedInk)
                    .multilineTextAlignment(.trailing)
                    .fixedSize(horizontal: false, vertical: true)
            }
        }
        .padding(.top, 2)
    }
}

extension View {
    /// The iMessage treatment for a failed send: a red exclamation beside the
    /// row and the whole row a tap target for Try Again or Delete Message, with
    /// Add and send first when a mention was refused. The row's accessibility
    /// element reads "Not sent" and carries the same actions
    /// (`messageRowAccessibility`). A row that is not failed is unchanged.
    func failedSendControls(_ message: MessagePresentation) -> some View {
        modifier(FailedSendControls(
            messageID: message.id,
            isFailed: message.isSendFailed,
            refusal: message.sendRefusal,
            canAddAndSend: message.canAddAndSend
        ))
    }
}

private struct FailedSendControls: ViewModifier {
    let messageID: String
    let isFailed: Bool
    let refusal: String?
    let canAddAndSend: Bool

    @State private var isAsking = false

    func body(content: Content) -> some View {
        if isFailed {
            content
                .padding(.trailing, 30)
                .overlay(alignment: .trailing) { mark }
                .contentShape(.rect)
                .onTapGesture { isAsking = true }
        } else {
            content
        }
    }

    /// Carries the dialog, so its popover points here and not at the row's middle.
    private var mark: some View {
        Image(systemName: "exclamationmark.circle.fill")
            .font(.title3)
            .foregroundStyle(.red)
            .accessibilityHidden(true)
            .confirmationDialog(
                "Your message was not sent.",
                isPresented: $isAsking,
                titleVisibility: .visible
            ) {
                if canAddAndSend {
                    Button("Add and send") { FailedSendRoutes.addAndSend?(messageID) }
                }
                Button("Try Again") { FailedSendRoutes.retry?(messageID) }
                Button("Delete Message", role: .destructive) { FailedSendRoutes.delete?(messageID) }
            } message: {
                if let refusal { Text(refusal) }
            }
    }
}
