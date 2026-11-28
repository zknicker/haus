import SwiftUI

/// A new Task's Project, Machine and model chips over its composer, as the
/// Ask anything sheet and the New Task screen both draw them. It takes the
/// keyboard when it appears. Send returns false to keep the draft when the
/// Server refuses. As the New Task screen at regular width it is a brief:
/// flat chips under the header, then a prompt card that fills the pane.
public struct AskAnythingComposer: View {
    @Binding private var text: String
    private let interaction: ComposerInteraction
    private let project: AskAnythingPicker
    private let machine: AskAnythingPicker
    private let model: AskAnythingPicker
    private let error: String?
    private let onSend: (String) async -> Bool
    private var isBrief = false

    @FocusState private var isFocused: Bool
    @Environment(\.isDenseDetail) private var isDense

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

    /// The same composer laid out as the New Task screen's brief.
    func brief() -> Self {
        var brief = self
        brief.isBrief = true
        return brief
    }

    var drawsBrief: Bool { isBrief && isDense }

    public var body: some View {
        Group {
            if drawsBrief {
                AskAnythingBrief {
                    inlinePicker(project, empty: "Project") { choice in
                        ChannelIconBox(appearance: choice.appearance, size: 16)
                    }
                    errorLine
                    NewTaskPromptCard(text: $text, isFocused: $isFocused, onSend: onSend) {
                        inlinePicker(machine, empty: "No Machine attached") { _ in
                            Image(systemName: "laptopcomputer").foregroundStyle(HausPlatformColor.mutedInk)
                        }
                        inlinePicker(model, empty: "No models") { _ in
                            Image(systemName: "sparkles").foregroundStyle(HausPlatformColor.mutedInk)
                        }
                    }
                }
            } else {
                VStack(alignment: .leading, spacing: 12) {
                    chips
                    errorLine
                    MessageComposerView(
                        text: $text,
                        interaction: interaction,
                        placeholder: "Start a Task",
                        isTextFocused: $isFocused,
                        allowsAttachments: false,
                        onSend: { content, _ in await onSend(content) }
                    )
                }
            }
        }
        .task { isFocused = true }
    }

    private var chips: some View {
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
    }

    @ViewBuilder
    private var errorLine: some View {
        if let error {
            Text(error)
                .font(.footnote)
                .foregroundStyle(.red)
                .padding(.horizontal, 16)
        }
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

    /// The desktop App's inline select: the mark, the choice and a chevron as
    /// plain text, with no capsule, in a 44 pt touch area.
    private func inlinePicker<Mark: View>(
        _ picker: AskAnythingPicker,
        empty: String,
        @ViewBuilder mark: @escaping (AskAnythingChoice) -> Mark
    ) -> some View {
        let choices = picker.choices
        let selected = choices.first { $0.id == picker.selection.wrappedValue }
        return Menu {
            Picker(empty, selection: picker.selection) {
                ForEach(choices) { choice in
                    Text(choice.name).tag(Optional(choice.id))
                }
            }
        } label: {
            HStack(spacing: 6) {
                if let selected { mark(selected) }
                Text(selected?.name ?? empty)
                    .hausFont(.denseChip)
                    .foregroundStyle(HausPlatformColor.ink)
                    .lineLimit(1)
                Image(systemName: "chevron.down")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(HausPlatformColor.mutedInk)
            }
            .padding(.horizontal, 6)
            .frame(minHeight: HausDensity.hitTarget)
            .contentShape(.rect)
        }
        .buttonStyle(.plain)
        .disabled(choices.isEmpty)
    }
}

/// The New Task brief's place in the pane, after the desktop App's Home: one
/// column at most 576 pt wide, set a little above the middle.
private struct AskAnythingBrief<Content: View>: View {
    @ViewBuilder let content: () -> Content

    var body: some View {
        GeometryReader { geometry in
            VStack(alignment: .leading, spacing: 8) {
                content()
            }
            .frame(maxWidth: 576)
            .padding(.horizontal, HausDensity.listInset)
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .padding(.bottom, geometry.size.height * 0.08)
        }
    }
}
