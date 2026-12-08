import SwiftUI

#Preview("Human profile") {
    NavigationStack {
        HumanProfileView(person: SettingsFixtures.viewer) { _, _ in }
    }
}
