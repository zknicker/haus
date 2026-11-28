import SwiftUI

/// The New Task brief's prompt, after the desktop App's Home composer: a
/// 16 pt card at least 112 pt tall with the text at its top and a toolbar at
/// its foot, the caller's pickers leading and Start trailing. Start clears
/// the card at once and brings the words back when the Server refuses them.
struct NewTaskPromptCard<Toolbar: View>: View {
    @Binding var text: String
    var isFocused: FocusState<Bool>.Binding
    let onSend: (String) async -> Bool
    @ViewBuilder let toolbar: () -> Toolbar

    @ScaledMetric(relativeTo: .subheadline) private var minHeight = HausDensity.promptMinHeight
    @ScaledMetric(relativeTo: .subheadline) private var actionRow = HausDensity.composerActionRow

    var body: some View {
        VStack(spacing: 0) {
            TextField("Start a Task", text: $text, axis: .vertical)
                .hausFont(.densePrompt)
                .lineLimit(1...8)
                .focused(isFocused)
                .padding(.horizontal, 12)
                .padding(.top, 12)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            HStack(spacing: 4) {
                toolbar()
                Spacer(minLength: 0)
                ComposerCircleButton(
                    icon: .send,
                    style: .send(canSend: canSend),
                    label: "Start task",
                    action: submit
                )
                .disabled(!canSend)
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
        guard !content.isEmpty else { return }
        text = ""
        Task {
            if await onSend(content) { return }
            text = text.isEmpty ? content : [content, text].joined(separator: "\n")
        }
    }
}
