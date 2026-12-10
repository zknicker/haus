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
    let sections: [AskAnythingPickerSection]
    let systemImage: String?

    /// One pick, such as the Project or the Device.
    public init(
        id: String,
        choices: [AskAnythingChoice],
        selection: Binding<String?>,
        empty: String,
        systemImage: String? = nil
    ) {
        self.init(
            id: id,
            sections: [AskAnythingPickerSection(title: id, choices: choices, selection: selection, empty: empty)],
            systemImage: systemImage
        )
    }

    /// Picks that read as one chip, as desktop's model selector holds the
    /// model and its effort: the chip names each pick, " · " between them,
    /// and its menu offers each in its own titled section.
    public init(id: String, sections: [AskAnythingPickerSection], systemImage: String? = nil) {
        self.id = id
        self.sections = sections
        self.systemImage = systemImage
    }

    var selected: AskAnythingChoice? { sections.first?.selected }

    /// The picked names, or the first section's empty text when nothing is picked.
    var label: String {
        [lead, refinement].compactMap(\.self).joined(separator: " · ")
    }

    /// The first picked name, which gives way first when the chip runs short.
    var lead: String {
        let names = sections.compactMap { $0.selected?.name }
        return names.first ?? sections.first?.empty ?? id
    }

    /// The names picked after the first, such as the effort, kept whole.
    var refinement: String? {
        let names = sections.compactMap { $0.selected?.name }.dropFirst()
        return names.isEmpty ? nil : names.joined(separator: " · ")
    }

    var isEmpty: Bool { sections.allSatisfy(\.choices.isEmpty) }
}

/// One titled group of a picker's menu and the pick it makes.
public struct AskAnythingPickerSection: Identifiable {
    public var id: String { title }
    let title: String
    let choices: [AskAnythingChoice]
    let selection: Binding<String?>
    let empty: String

    public init(title: String, choices: [AskAnythingChoice], selection: Binding<String?>, empty: String) {
        self.title = title
        self.choices = choices
        self.selection = selection
        self.empty = empty
    }

    var selected: AskAnythingChoice? { choices.first { $0.id == selection.wrappedValue } }
}

/// The sheet the accessory opens on a stacked tab: a new Task in a chosen
/// Project, on a chosen Machine with a chosen model, as the web App's Home
/// composer starts one.
/// The sheet is exactly as tall as its chips and composer, so it rides on
/// the keyboard with no empty drawer above them.
public struct AskAnythingCard: View {
    private let composer: AskAnythingComposer

    @State private var content: CGFloat = 180
    /// The home indicator's inset while the keyboard covers it: the sheet
    /// keeps that inset above the keyboard, so the detent gives it back.
    @State private var covered: CGFloat = 0

    public init(composer: AskAnythingComposer) {
        self.composer = composer
    }

    public var body: some View {
        composer
            .environment(\.composerIsOpaque, true)
            .padding(.top, 14)
            .padding(.bottom, 8)
            .fixedSize(horizontal: false, vertical: true)
            .onGeometryChange(for: CGFloat.self, of: \.size.height) { content = $0 }
            .frame(maxHeight: .infinity, alignment: .bottom)
            .onKeyboardCoveringHomeInset { covered = $0 }
            .presentationDetents([.height(content - covered)])
            .presentationDragIndicator(.visible)
    }
}

private extension View {
    func onKeyboardCoveringHomeInset(_ action: @escaping (CGFloat) -> Void) -> some View {
        #if os(iOS)
        self
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillShowNotification)) { _ in
                let window = UIApplication.shared.connectedScenes
                    .compactMap { ($0 as? UIWindowScene)?.keyWindow }
                    .first
                action(window?.safeAreaInsets.bottom ?? 0)
            }
            .onReceive(NotificationCenter.default.publisher(for: UIResponder.keyboardWillHideNotification)) { _ in
                action(0)
            }
        #else
        self
        #endif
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
