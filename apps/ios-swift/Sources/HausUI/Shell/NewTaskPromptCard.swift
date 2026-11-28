import SwiftUI

/// The New Task brief's prompt, after the desktop App's Home composer: a
/// 16 pt card at least 112 pt tall with the text at its top and a toolbar at
/// its foot, the caller's pickers leading and Start trailing. While the
/// Server starts the Task the words stay, dimmed, and Start spins; a start
/// clears them and a refusal leaves them for another try.
struct NewTaskPromptCard<Toolbar: View>: View {
    @Binding var text: String
    var isFocused: FocusState<Bool>.Binding
    let onSend: (String) async -> Bool
    @ViewBuilder let toolbar: () -> Toolbar

    @State private var isStarting = false
    @ScaledMetric(relativeTo: .subheadline) private var minHeight = HausDensity.promptMinHeight
    @ScaledMetric(relativeTo: .subheadline) private var actionRow = HausDensity.composerActionRow

    var body: some View {
        VStack(spacing: 0) {
            TextField("Start a Task", text: $text, axis: .vertical)
                .hausFont(.densePrompt)
                .lineLimit(1...8)
                .focused(isFocused)
                .disabled(isStarting)
                .opacity(isStarting ? 0.5 : 1)
                .padding(.horizontal, 12)
                .padding(.top, 12)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            HStack(spacing: 4) {
                toolbar()
                Spacer(minLength: 0)
                if isStarting {
                    ProgressView()
                        .frame(width: HausDensity.sendButton, height: HausDensity.sendButton)
                        .padding(.horizontal, 4)
                        .accessibilityLabel("Starting task")
                } else {
                    ComposerCircleButton(
                        icon: .send,
                        style: .send(canSend: canSend),
                        label: "Start task",
                        action: submit
                    )
                    .disabled(!canSend)
                }
            }
            .padding(.leading, 6)
            .padding(.trailing, 4)
            .frame(height: actionRow)
            .padding(.bottom, 4)
        }
        .frame(maxWidth: .infinity, minHeight: minHeight)
        .fixedSize(horizontal: false, vertical: true)
        .contentShape(.rect)
        .onTapGesture { isFocused.wrappedValue = true }
        .composerSurface(cornerRadius: HausDensity.radiusLarge, isFlat: true)
    }

    private var canSend: Bool {
        !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private func submit() {
        let content = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !content.isEmpty, !isStarting else { return }
        isStarting = true
        Task {
            let started = await onSend(content)
            isStarting = false
            if started { text = "" }
        }
    }
}
