import SwiftUI

/// The compact Task chat's Details, opened from its `…` menu: the same cells
/// the Task pane leads with at regular width.
struct TaskChatDetailsSheet: View {
    let details: TaskDetailsPresentation
    let onOpenOrigin: () -> Void

    @Environment(\.dismiss) private var dismiss

    var body: some View {
        NavigationStack {
            ScrollView {
                TaskDetailsSection(details: details, onOpenOrigin: onOpenOrigin)
                    .padding(.horizontal, HausDensity.listInset)
            }
            .background(HausPlatformColor.canvas)
            .navigationTitle("Details")
            .hausInlineNavigationTitle()
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .presentationDetents([.medium, .large])
    }
}
