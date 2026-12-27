import HausModels
import SwiftUI

/// The name field channel and Project forms share. A typed space becomes the
/// dash the name needs.
struct HandleNameField: View {
    let title: String
    @Binding var name: String
    let issue: String?
    let onSubmit: () -> Void

    @FocusState private var isFocused: Bool

    var body: some View {
        TextField(title, text: $name)
            .hausHandleInput()
            .submitLabel(.done)
            .focused($isFocused)
            .onSubmit(onSubmit)
            .onChange(of: name) { name = HandleName.typed(name) }
            .task { isFocused = true }
        if let issue {
            Text(issue)
                .font(.footnote)
                .foregroundStyle(.red)
        }
    }
}

enum ChannelNameIssue {
    static let message =
        "Channel names are single handles: letters, numbers, dashes, or underscores — no spaces, up to 32 characters."

    static func of(_ name: String) -> String? {
        name.isEmpty || HandleName.isValid(name) ? nil : message
    }
}
