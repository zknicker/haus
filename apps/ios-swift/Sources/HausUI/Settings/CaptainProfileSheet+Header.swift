import SwiftUI
#if os(iOS)
import PhotosUI
#endif

/// The profile's top: the photo, with upload or generate for an Owner or
/// Admin, then the name edited in place over the handle.
struct CaptainProfileHeader: View {
    let agent: SettingsAgent
    let canEdit: Bool
    @Binding var name: String
    @Binding var handle: String
    let saveAvatar: @MainActor @Sendable (AvatarImagePayload) async throws -> Void
    let generateAvatar: @MainActor @Sendable (String) async throws -> AvatarImagePayload

    @State private var generation: AvatarGenerationSession?
    @State private var photoFailure: String?

    var body: some View {
        VStack(spacing: 10) {
            CaptainMark(name: agent.displayName, side: Self.side, isWorking: agent.presence == .working) {
                AvatarView(name: agent.displayName, url: agent.avatarURL, initials: agent.initials, size: Self.side * 2.squareRoot())
            }
            .overlay(alignment: .bottomTrailing) {
                if canEdit {
                    CaptainPhotoMenu(
                        onPicked: saveAvatar,
                        onGenerate: {
                            let session = AvatarGenerationSession()
                            session.opened()
                            generation = session
                        },
                        failure: $photoFailure
                    )
                    .offset(x: 6, y: 6)
                }
            }
            VStack(spacing: 2) {
                TextField("Name", text: $name)
                    .hausFont(.profileName)
                    .foregroundStyle(HausPlatformColor.ink)
                    .multilineTextAlignment(.center)
                    .textFieldStyle(.plain)
                    .hausWordsAutocapitalization()
                    .submitLabel(.done)
                    .disabled(!canEdit)
                    .accessibilityLabel("Name")
                TextField("Handle", text: $handle)
                    .textFieldStyle(.plain)
                    .multilineTextAlignment(.center)
                    .autocorrectionDisabled()
                    #if os(iOS)
                    .textInputAutocapitalization(.never)
                    .keyboardType(.asciiCapable)
                    #endif
                    .disabled(!canEdit)
                    .accessibilityLabel("Handle")
                    .hausFont(.chrome)
                    .foregroundStyle(HausPlatformColor.mutedInk)
            }
        }
        .frame(maxWidth: .infinity)
        .padding(.vertical, 8)
        .sheet(item: $generation) { session in
            AgentAvatarGenerationView(
                agentName: agent.displayName,
                currentAvatarURL: agent.avatarURL,
                initials: agent.initials,
                session: session,
                onGenerate: { concept in try await generateAvatar(concept) },
                onSave: { payload in try await saveAvatar(payload) }
            )
        }
        .alert(
            "Photo unavailable",
            isPresented: Binding(get: { photoFailure != nil }, set: { if !$0 { photoFailure = nil } })
        ) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(photoFailure ?? "")
        }
    }

    private static let side: CGFloat = 84
}

extension HausTextRole {
    /// A profile's name, edited in place under its photo.
    static let profileName = HausTextRole(size: HausDesignTokens.text2XL, weight: .semibold, textStyle: .title2)
}

extension AvatarGenerationSession: Identifiable {}

/// The camera badge on the photo: Choose photo, or Generate.
private struct CaptainPhotoMenu: View {
    let onPicked: @MainActor @Sendable (AvatarImagePayload) async throws -> Void
    let onGenerate: () -> Void
    @Binding var failure: String?

    @State private var isPicking = false
    @State private var isSaving = false
    #if os(iOS)
    @State private var item: PhotosPickerItem?
    #endif

    var body: some View {
        Menu {
            #if os(iOS)
            Button("Choose Photo", systemImage: "photo") { isPicking = true }
            #endif
            Button("Generate Avatar", systemImage: "sparkles", action: onGenerate)
        } label: {
            Group {
                if isSaving {
                    ProgressView().controlSize(.small)
                } else {
                    HausIcon(.camera, size: 15, weight: 2)
                }
            }
            .foregroundStyle(HausPlatformColor.ink)
            .frame(width: 30, height: 30)
            .background(HausPlatformColor.fill, in: .circle)
            .overlay { Circle().stroke(HausPlatformColor.canvas, lineWidth: 2) }
            .frame(width: HausDensity.hitTarget, height: HausDensity.hitTarget)
            .contentShape(.circle)
        }
        .menuIndicator(.hidden)
        .disabled(isSaving)
        .accessibilityLabel("Change photo")
        #if os(iOS)
        .photosPicker(isPresented: $isPicking, selection: $item, matching: .images, photoLibrary: .shared())
        .onChange(of: item) { _, picked in
            guard let picked else { return }
            Task { await save(picked) }
        }
        #endif
    }

    #if os(iOS)
    private func save(_ picked: PhotosPickerItem) async {
        isSaving = true
        defer {
            isSaving = false
            item = nil
        }
        do {
            guard let data = try await picked.loadTransferable(type: Data.self) else {
                throw AvatarImageProcessingError.invalidImage
            }
            try await onPicked(try AvatarImageProcessor.process(data: data))
        } catch is CancellationError {
            return
        } catch {
            failure = (error as? LocalizedError)?.errorDescription ?? error.localizedDescription
        }
    }
    #endif
}
