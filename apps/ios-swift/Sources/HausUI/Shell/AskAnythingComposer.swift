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

    /// Capsules at their natural width, wrapping rather than scrolling, on the
    /// composer's own raised surface: controls in a sheet's content, which is
    /// glass already, take one solid system fill rather than more glass.
    private var chips: some View {
        ChipFlowLayout {
            picker(project)
            ForEach(settings) { picker($0) }
        }
        .buttonStyle(.plain)
        .padding(.horizontal, 16)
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
                mark(picker, size: 16, ink: .secondary)
                Text(picker.label)
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                Image(systemName: "chevron.down")
                    .imageScale(.small)
                    .foregroundStyle(.secondary)
            }
            .font(.subheadline.weight(.medium))
            .padding(.horizontal, 12)
            .padding(.vertical, 8)
            .composerSurface(cornerRadius: .infinity, isFlat: false, isRaised: true)
            .contentShape(.capsule)
        }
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

    /// One separated group of checkmarked choices per pick, the short ones
    /// (effort, base branch) first so they sit nearest the chip and a long
    /// model list never buries them. iOS menus draw no section titles, so a
    /// separator alone tells the groups apart. A group with nothing to offer
    /// is left out.
    @ViewBuilder
    private func menuContent(_ picker: AskAnythingPicker) -> some View {
        let sections = picker.sections.filter { !$0.choices.isEmpty }
        if sections.count == 1, let only = sections.first {
            choicePicker(only).labelsHidden()
        } else {
            ForEach(sections.dropFirst() + sections.prefix(1)) { section in
                choicePicker(section)
            }
        }
    }

    private func choicePicker(_ section: AskAnythingPickerSection) -> some View {
        Picker(section.title, selection: section.selection) {
            ForEach(section.choices) { choice in
                Text(choice.name).tag(Optional(choice.id))
            }
        }
        .pickerStyle(.inline)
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
