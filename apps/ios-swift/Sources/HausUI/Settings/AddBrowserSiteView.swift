import HausModels
import SwiftUI

/// The website and the device it is restricted to.
struct AddBrowserSiteView: View {
    @Environment(\.dismiss) private var dismiss

    let devices: [SettingsComputer]
    let add: @MainActor (_ domain: String, _ deviceID: String) async throws -> Void

    @State private var domain = ""
    @State private var deviceID: String?
    @State private var isSaving = false
    @State private var failure: String?
    @FocusState private var isDomainFocused: Bool

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("Website", text: $domain, prompt: Text(verbatim: "example.com"))
                        .hausHandleInput()
                        #if os(iOS)
                        .keyboardType(.URL)
                        #endif
                        .focused($isDomainFocused)
                        .onSubmit(submit)
                    devicePicker
                } footer: {
                    if let failure {
                        Text(failure).foregroundStyle(HausPlatformColor.critical)
                    }
                }
                .disabled(isSaving)
            }
            .navigationTitle("Add site restriction")
            .hausInlineNavigationTitle()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Cancel") { dismiss() }
                        .disabled(isSaving)
                }
                ToolbarItem(placement: .confirmationAction) {
                    if isSaving {
                        ProgressView()
                    } else {
                        Button(role: .confirm, action: submit)
                            .disabled(!canSubmit)
                            .accessibilityLabel("Add site restriction")
                    }
                }
            }
            .onAppear { isDomainFocused = true }
        }
        .interactiveDismissDisabled(isSaving)
        .presentationDetents([.large])
        .presentationDragIndicator(.visible)
        .presentationBackground(HausPlatformColor.groupedBackground)
    }

    private var devicePicker: some View {
        Menu {
            BrowserDevicePicker(title: "Device", devices: devices, selection: $deviceID)
        } label: {
            HStack(spacing: SettingsCardMetrics.valueGap) {
                SettingsValueLayout {
                    Text("Device").foregroundStyle(HausPlatformColor.ink)
                } value: {
                    Text(deviceName).foregroundStyle(HausPlatformColor.mutedInk).settingsRowValueText()
                }
                SettingsChevron()
            }
            .contentShape(.rect)
        }
        .menuStyle(.button)
        .buttonStyle(.pressableRow)
        .menuIndicator(.hidden)
        .accessibilityLabel("Device, \(deviceName)")
    }

    private var deviceName: String {
        devices.first { $0.id == deviceID }?.name ?? "Choose device"
    }

    private var canSubmit: Bool {
        !isSaving && deviceID != nil && !domain.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty
    }

    private func submit() {
        guard canSubmit, let deviceID else { return }
        isSaving = true
        failure = nil
        Task {
            defer { isSaving = false }
            do {
                try await add(domain, deviceID)
                dismiss()
            } catch {
                failure = error.localizedDescription
            }
        }
    }
}

#Preview("Add site restriction") {
    AddBrowserSiteView(devices: SettingsFixtures.computers, add: { _, _ in })
}
