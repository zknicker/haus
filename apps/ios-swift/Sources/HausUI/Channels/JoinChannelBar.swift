import SwiftUI

/// What stands where the composer would in a channel the reader isn't in.
struct JoinChannelBar: View {
    let join: @MainActor () async throws -> Void

    @State private var isJoining = false
    @State private var failure: String?

    var body: some View {
        VStack(spacing: 8) {
            if let failure {
                Text(failure)
                    .font(.footnote)
                    .foregroundStyle(HausPlatformColor.critical)
                    .multilineTextAlignment(.center)
            }
            Button(action: submit) {
                Text("Join channel")
                    .font(.body.weight(.semibold))
                    .padding(.horizontal, 8)
            }
            .buttonStyle(.glassProminent)
            .buttonBorderShape(.capsule)
            .controlSize(.large)
            .disabled(isJoining)
        }
        .frame(maxWidth: .infinity)
        .padding(.horizontal, 16)
        .padding(.bottom, 6)
    }

    private func submit() {
        guard !isJoining else { return }
        isJoining = true
        Task {
            defer { isJoining = false }
            do {
                try await join()
                failure = nil
            } catch {
                failure = error.localizedDescription
            }
        }
    }
}

#Preview("Join channel") {
    JoinChannelBar(join: {})
}
