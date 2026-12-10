import SwiftUI

/// A new Task's Project, then its settings (Machine, model, effort, repo and
/// branch, in desktop Home's order) over its composer, as the Ask anything
/// sheet and the New Task screen both draw them. It takes the keyboard when it
/// appears. Send returns false to keep the draft when the Server refuses. As
/// the New Task screen at regular width it is a brief: the Project under the
/// header, then a prompt card that fills the pane with the settings in it.
public struct AskAnythingComposer: View {
    @Binding private var text: String
    private let interaction: ComposerInteraction
    private let project: AskAnythingPicker
    private let settings: [AskAnythingPicker]
    private let error: String?
    private let onSend: (String) async -> Bool
    private var isBrief = false

    @FocusState private var isFocused: Bool
    @Environment(\.isDenseDetail) private var isDense

    public init(
        text: Binding<String>,
        interaction: ComposerInteraction,
        project: AskAnythingPicker,
        settings: [AskAnythingPicker],
        error: String?,
        onSend: @escaping (String) async -> Bool
    ) {
        _text = text
        self.interaction = interaction
        self.project = project
        self.settings = settings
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
                    inlinePicker(project)
                    NewTaskPromptCard(text: $text, isFocused: $isFocused, onSend: onSend) {
                        ChipFlowLayout(spacing: 4, lineSpacing: 0) {
                            ForEach(settings) { inlinePicker($0) }
                        }
                    }
                    errorLine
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

    /// Two rows that never scroll, so no glass capsule is cut at an edge:
    /// where the Task runs (the Project and the first setting, its Device)
    /// over how it runs (the rest). A chip too wide for its row shortens
    /// its name in the middle instead of pushing out a third row.
    private var chips: some View {
        VStack(alignment: .leading, spacing: 8) {
            chipRow([project] + settings.prefix(1))
            chipRow(Array(settings.dropFirst()))
        }
        .padding(.horizontal, 16)
    }

    private func chipRow(_ pickers: [AskAnythingPicker]) -> some View {
        HStack(spacing: 8) {
            ForEach(pickers) { picker($0) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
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

    private func picker(_ picker: AskAnythingPicker) -> some View {
        Menu {
            menuContent(picker)
        } label: {
            HStack(spacing: 6) {
                mark(picker, size: 18, ink: .secondary)
                HStack(spacing: 0) {
                    Text(picker.lead)
                        .lineLimit(1)
                    if let refinement = picker.refinement {
                        Text(" · \(refinement)")
                            .lineLimit(1)
                            .fixedSize()
                    }
                }
                .font(.callout.weight(.medium))
                Image(systemName: "chevron.down")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.secondary)
            }
            .padding(.horizontal, 12)
            .frame(height: 33)
            .glassEffect(.regular.interactive(), in: .capsule)
        }
        .buttonStyle(.plain)
        .disabled(picker.isEmpty)
        .accessibilityLabel(picker.id)
        .accessibilityValue(picker.label)
    }

    /// The desktop App's inline select: the mark, the choice and a chevron as
    /// plain text, with no capsule, in a 44 pt touch area.
    private func inlinePicker(_ picker: AskAnythingPicker) -> some View {
        Menu {
            menuContent(picker)
        } label: {
            HStack(spacing: 6) {
                mark(picker, size: 16, ink: HausPlatformColor.mutedInk)
                Text(picker.label)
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
        .disabled(picker.isEmpty)
        .accessibilityLabel(picker.id)
        .accessibilityValue(picker.label)
    }

    /// The first section inline and each later one (effort, base branch) as
    /// a titled row above it that opens its own list, so a long model list
    /// never buries the effort. Every list checks its current choice, and a
    /// section with nothing to offer is left out.
    @ViewBuilder
    private func menuContent(_ picker: AskAnythingPicker) -> some View {
        let refinements = picker.sections.dropFirst().filter { !$0.choices.isEmpty }
        ForEach(refinements) { section in
            Menu {
                choicePicker(section)
            } label: {
                Text(section.title)
                Text(section.selected?.name ?? section.empty)
            }
        }
        if let primary = picker.sections.first {
            Section { choicePicker(primary) }
        }
    }

    private func choicePicker(_ section: AskAnythingPickerSection) -> some View {
        Picker(section.title, selection: section.selection) {
            ForEach(section.choices) { choice in
                Text(choice.name).tag(Optional(choice.id))
            }
        }
        .pickerStyle(.inline)
        .labelsHidden()
    }

    @ViewBuilder
    private func mark(_ picker: AskAnythingPicker, size: CGFloat, ink: some ShapeStyle) -> some View {
        if let systemImage = picker.systemImage {
            Image(systemName: systemImage).foregroundStyle(ink)
        } else if let selected = picker.selected {
            ChannelIconBox(appearance: selected.appearance, size: size)
        }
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
