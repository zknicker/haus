import SwiftUI

/// The shared vertical composer stack. Keeping the mention picker beside the
/// surface preserves their single layout animation while keeping
/// `MessageComposerView` focused on input and attachment behavior. The reply
/// being composed rides inside the surface (`InlineReplyComposerReference`).
struct MessageComposerStack<Surface: View>: View {
    @Binding var text: String
    let mentionOptions: [MentionOptionPresentation]
    private let surface: () -> Surface

    init(
        text: Binding<String>,
        mentionOptions: [MentionOptionPresentation],
        @ViewBuilder surface: @escaping () -> Surface
    ) {
        _text = text
        self.mentionOptions = mentionOptions
        self.surface = surface
    }

    var body: some View {
        let isMentionPickerActive = MessageComposerMentionPicker.isActive(
            text: text,
            options: mentionOptions
        )
        return VStack(alignment: .leading, spacing: 8) {
            MessageComposerMentionPicker(text: $text, options: mentionOptions)
            surface()
        }
        // Keyed on the card's presence, never on its contents: filtering reflows the rows without
        // replaying the entrance, and the stack still animates the height the card takes so the
        // input rides up rather than jumping.
        .animation(
            isMentionPickerActive ? MentionPickerMotion.arrive : MentionPickerMotion.leave,
            value: isMentionPickerActive
        )
    }
}
