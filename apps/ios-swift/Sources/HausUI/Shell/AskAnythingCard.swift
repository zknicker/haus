import SwiftUI

/// A Project, Machine, or model the "Ask anything" card can pick.
public struct AskAnythingChoice: Identifiable, Hashable, Sendable {
    public let id: String
    public let name: String
    public let appearance: ChannelAppearance

    public init(id: String, name: String, appearance: ChannelAppearance = .default) {
        self.id = id
        self.name = name
        self.appearance = appearance
    }
}

/// One pick of the card: what it offers, what is picked, what it reads with
/// nothing to offer, and the glyph that leads it (a Project leads with its
/// own tile instead).
public struct AskAnythingPicker: Identifiable {
    public let id: String
    let choices: [AskAnythingChoice]
    let selection: Binding<String?>
    let empty: String
    let systemImage: String?

    public init(
        id: String,
        choices: [AskAnythingChoice],
        selection: Binding<String?>,
        empty: String,
        systemImage: String? = nil
    ) {
        self.id = id
        self.choices = choices
        self.selection = selection
        self.empty = empty
        self.systemImage = systemImage
    }
}

/// The sheet the accessory opens on a stacked tab: a new Task in a chosen
/// Project, on a chosen Machine with a chosen model, as the web App's Home
/// composer starts one.
public struct AskAnythingCard: View {
    private let composer: AskAnythingComposer

    public init(composer: AskAnythingComposer) {
        self.composer = composer
    }

    public var body: some View {
        composer
            .padding(.top, 20)
            .padding(.bottom, 8)
            .presentationDetents([.height(220), .medium])
            .presentationDragIndicator(.visible)
    }
}

/// Beside a split tab's list, a new Task's own screen: an empty transcript
/// with the chips and composer at its foot, riding the keyboard. At regular
/// width it is a top-anchored brief under a leading 20 pt title instead.
public struct NewTaskScreen: View {
    private let composer: AskAnythingComposer

    @Environment(\.isDenseDetail) private var isDense
    @Environment(\.shellChrome) private var shellChrome

    public init(composer: AskAnythingComposer) {
        self.composer = composer
    }

    public var body: some View {
        if isDense, shellChrome == .stock {
            composer.brief()
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
                .background(HausPlatformColor.canvas)
                .navigationTitle("")
                .hausInlineNavigationTitle()
                .toolbar {
                    ToolbarItem(placement: Self.titlePlacement) {
                        Text("New Task")
                            .hausFont(.densePageTitle)
                            .foregroundStyle(HausPlatformColor.label)
                            .accessibilityAddTraits(.isHeader)
                            .fixedSize()
                    }
                    .sharedBackgroundVisibility(.hidden)
                }
        } else {
            Color.clear
                .frame(maxWidth: .infinity, maxHeight: .infinity)
                .safeAreaInset(edge: .bottom, spacing: 0) {
                    composer.padding(.bottom, 8)
                }
                .background(HausPlatformColor.canvas)
                .inlineNavigationTitle("New Task", subtitle: nil)
        }
    }

    private static var titlePlacement: ToolbarItemPlacement {
        #if os(iOS)
        .topBarLeading
        #else
        .principal
        #endif
    }
}

/// The tab bar's accessory: an "Ask anything" field that opens the card.
public struct AskAnythingAccessory: View {
    private let action: () -> Void

    public init(action: @escaping () -> Void) {
        self.action = action
    }

    public var body: some View {
        Button(action: action) {
            HStack(spacing: 10) {
                Image(systemName: "plus")
                    .font(.body.weight(.medium))
                    .frame(width: 35, height: 35)
                    .background(HausPlatformColor.label.opacity(0.12), in: .circle)
                Text("Ask anything")
                    .foregroundStyle(.secondary)
                Spacer(minLength: 0)
            }
            .padding(.horizontal, 6)
            .frame(maxWidth: .infinity, minHeight: 47)
            .contentShape(Rectangle())
        }
        .buttonStyle(.plain)
        .accessibilityLabel("Ask anything")
        .accessibilityHint("Starts a Task")
    }
}
