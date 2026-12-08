import SwiftUI

#if os(iOS)
import UIKit

/// Select Text: the message's words in one selectable text view, all of them
/// selected to start, since a transcript body is drawn block by block and a
/// selection there cannot cross two blocks.
struct SelectableMessageText: View {
    let text: String
    let onDone: () -> Void

    var body: some View {
        NavigationStack {
            SelectableTextView(text: text)
                .padding(.horizontal, 16)
                .navigationTitle("Select Text")
                .hausInlineNavigationTitle()
                .toolbar {
                    ToolbarItem(placement: .confirmationAction) {
                        Button("Done", action: onDone)
                    }
                }
        }
    }
}

private struct SelectableTextView: UIViewRepresentable {
    let text: String

    func makeUIView(context: Context) -> UITextView {
        let view = UITextView()
        view.isEditable = false
        view.isSelectable = true
        view.backgroundColor = .clear
        view.font = .preferredFont(forTextStyle: .body)
        view.adjustsFontForContentSizeCategory = true
        view.textColor = .label
        view.text = text
        Task { @MainActor in
            view.becomeFirstResponder()
            view.selectedRange = NSRange(location: 0, length: (text as NSString).length)
        }
        return view
    }

    func updateUIView(_ view: UITextView, context: Context) {
        if view.text != text { view.text = text }
    }
}
#endif
