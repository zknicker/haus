import SwiftUI

/// Opens one Captain's profile sheet (`HausSheet.captainProfile`). The App
/// installs it at the shell; a tile or row menu, the Chat header's More, and
/// Chat details call it with the Captain's id.
public struct OpenCaptainProfileAction {
    private let open: @MainActor (String) -> Void

    public init(_ open: @escaping @MainActor (String) -> Void) {
        self.open = open
    }

    @MainActor
    public func callAsFunction(_ agentID: String) {
        open(agentID)
    }
}

extension EnvironmentValues {
    /// Nil outside the authenticated shell, such as in previews.
    @Entry public var openCaptainProfile: OpenCaptainProfileAction?
}
