import SwiftUI

/// A new Task's Project, Machine and model chips over its composer, as the
/// Ask anything sheet and the New Task screen both draw them. It takes the
/// keyboard when it appears. Send returns false to keep the draft when the
/// Server refuses.
public struct AskAnythingComposer: View {
    @Binding private var text: String
    private let interaction: ComposerInteraction
    private let project: AskAnythingPicker
    private let machine: AskAnythingPicker
    private let model: AskAnythingPicker
    private let error: String?
    private let onSend: (String) async -> Bool

    @FocusState private var isFocused: Bool

    public init(
        text: Binding<String>,
        interaction: ComposerInteraction,
        project: AskAnythingPicker,
        machine: AskAnythingPicker,
        model: AskAnythingPicker,
        error: String?,
        onSend: @escaping (String) async -> Bool
    ) {
        _text = text
        self.interaction = interaction
        self.project = project
        self.machine = machine
        self.model = model
        self.error = error
        self.onSend = onSend
    }

    public var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            ScrollView(.horizontal) {
                HStack(spacing: 8) {
                    picker(project, empty: "No projects") { choice in
                        ChannelIconBox(appearance: choice.appearance, size: 18)
                    }
                    picker(machine, empty: "No Machine attached") { _ in
                        Image(systemName: "laptopcomputer").foregroundStyle(.secondary)
                    }
                    picker(model, empty: "No models") { _ in
                        Image(systemName: "sparkles").foregroundStyle(.secondary)
                    }
                }
                .padding(.horizontal, 16)
            }
            .scrollIndicators(.hidden)
            if let error {
                Text(error)
                    .font(.footnote)
                    .foregroundStyle(.red)
                    .padding(.horizontal, 16)
            }
            MessageComposerView(
                text: $text,
                interaction: interaction,
                placeholder: "Start a Task",
                isTextFocused: $isFocused,
                allowsAttachments: false,
                onSend: { content, _ in await onSend(content) }
            )
        }
        .task { isFocused = true }
    }

    private func picker<Mark: View>(
        _ picker: AskAnythingPicker,
        empty: String,
        @ViewBuilder mark: @escaping (AskAnythingChoice) -> Mark
    ) -> some View {
        let choices = picker.choices
        let selected = choices.first { $0.id == picker.selection.wrappedValue }
        return Menu {
            ForEach(choices) { choice in
                Button(choice.name) { picker.selection.wrappedValue = choice.id }
            }
        } label: {
            HStack(spacing: 6) {
                if let selected { mark(selected) }
                Text(selected?.name ?? empty)
                    .font(.callout.weight(.medium))
                    .lineLimit(1)
                Image(systemName: "chevron.down")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            .padding(.horizontal, 12)
            .frame(height: 33)
            .glassEffect(.regular.interactive(), in: .capsule)
        }
        .buttonStyle(.plain)
        .disabled(choices.isEmpty)
    }
}
