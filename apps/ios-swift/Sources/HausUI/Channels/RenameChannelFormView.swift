import HausModels
import SwiftUI

public struct RenameChannelFormView: View {
    @Environment(\.dismiss) private var dismiss

    private let currentName: String
    private let rename: @MainActor (_ name: String) async throws -> Void

    @State private var name: String
    @State private var isSubmitting = false
    @State private var submitError: String?

    public init(name: String, rename: @escaping @MainActor (_ name: String) async throws -> Void) {
        currentName = name
        _name = State(initialValue: name)
        self.rename = rename
    }

    public var body: some View {
        NavigationStack {
            Form {
                HandleNameField(
                    title: "Channel name",
                    name: $name,
                    issue: ChannelNameIssue.of(name) ?? submitError,
                    onSubmit: submit
                )
            }
            .navigationTitle("Rename channel")
            .hausInlineNavigationTitle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(action: submit) {
                        if isSubmitting { ProgressView() } else { Text("Save") }
                    }
                    .disabled(!canSubmit)
                }
            }
        }
        .presentationDetents([.medium])
        .presentationDragIndicator(.visible)
        .presentationBackground(HausPlatformColor.groupedBackground)
    }

    private var canSubmit: Bool {
        HandleName.isValid(name) && name != currentName && !isSubmitting
    }

    private func submit() {
        guard canSubmit else { return }
        isSubmitting = true
        submitError = nil
        Task {
            defer { isSubmitting = false }
            do {
                try await rename(name)
                dismiss()
            } catch {
                submitError = error.localizedDescription
            }
        }
    }
}

#Preview("Rename channel") {
    RenameChannelFormView(name: "planning", rename: { _ in })
}
