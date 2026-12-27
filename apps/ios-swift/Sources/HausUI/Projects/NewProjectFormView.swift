import HausModels
import SwiftUI

public struct NewProjectFormView: View {
    @Environment(\.dismiss) private var dismiss

    private let create: @MainActor (_ name: String) async throws -> Void

    @State private var name = ""
    @State private var isSubmitting = false
    @State private var submitError: String?

    public init(create: @escaping @MainActor (_ name: String) async throws -> Void) {
        self.create = create
    }

    public var body: some View {
        NavigationStack {
            Form {
                Section {
                    HandleNameField(
                        title: "Project name",
                        name: $name,
                        issue: Self.issue(name),
                        onSubmit: submit
                    )
                } header: {
                    Text("Project")
                } footer: {
                    Text("Use up to 32 characters: letters, numbers, hyphens, and underscores.")
                }
            }
            .navigationTitle("New project")
            .hausInlineNavigationTitle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                }
                ToolbarItem(placement: .confirmationAction) {
                    Button(action: submit) {
                        if isSubmitting { ProgressView() } else { Text("Create") }
                    }
                    .disabled(!canSubmit)
                }
            }
            .alert("Couldn’t create project", isPresented: hasSubmitError) {
                Button("OK") { submitError = nil }
            } message: {
                Text(submitError ?? "")
            }
        }
        .presentationDetents([.large])
        .presentationDragIndicator(.visible)
        .presentationBackground(HausPlatformColor.groupedBackground)
    }

    /// An untouched empty field is not an error; the disabled Create button and
    /// the footer already explain the rules.
    nonisolated static func issue(_ name: String) -> String? {
        if name.isEmpty || HandleName.isValid(name) { return nil }
        return name.count > 32 ? "Use 32 characters or fewer." : "Use letters, numbers, hyphens, or underscores."
    }

    private var canSubmit: Bool {
        HandleName.isValid(name) && !isSubmitting
    }

    private var hasSubmitError: Binding<Bool> {
        Binding(get: { submitError != nil }, set: { if !$0 { submitError = nil } })
    }

    private func submit() {
        guard canSubmit else { return }
        isSubmitting = true
        Task {
            defer { isSubmitting = false }
            do {
                try await create(name)
                dismiss()
            } catch {
                submitError = error.localizedDescription
            }
        }
    }
}

#Preview("New project") {
    NewProjectFormView(create: { _ in })
}
