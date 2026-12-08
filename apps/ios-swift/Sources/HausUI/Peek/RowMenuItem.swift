import SwiftUI
#if os(iOS)
import UIKit
#endif

/// One entry in a row's long-press menu: an action, or a submenu of them.
/// Kept as data so the menu can sit under a peek of the row's destination,
/// which only UIKit's context menu draws.
struct RowMenuItem {
    enum Kind {
        case action(() -> Void)
        case submenu([[RowMenuItem]])
    }

    let title: String
    var systemImage: String?
    var isDestructive = false
    var isDisabled = false
    var isChecked = false
    let kind: Kind

    static func action(
        _ title: String,
        systemImage: String? = nil,
        isDestructive: Bool = false,
        isDisabled: Bool = false,
        isChecked: Bool = false,
        perform: @escaping () -> Void
    ) -> Self {
        Self(
            title: title,
            systemImage: systemImage,
            isDestructive: isDestructive,
            isDisabled: isDisabled,
            isChecked: isChecked,
            kind: .action(perform)
        )
    }

    static func submenu(_ title: String, systemImage: String, groups: [[RowMenuItem]]) -> Self {
        Self(title: title, systemImage: systemImage, kind: .submenu(groups))
    }
}

#if os(iOS)
@MainActor
enum RowMenuBuilder {
    /// The groups as one menu, each group divided from the next.
    static func menu(_ groups: [[RowMenuItem]], title: String = "") -> UIMenu {
        UIMenu(title: title, children: inline(groups))
    }

    private static func inline(_ groups: [[RowMenuItem]]) -> [UIMenuElement] {
        groups.filter { !$0.isEmpty }.map { group in
            UIMenu(options: .displayInline, children: group.map(element))
        }
    }

    private static func element(_ item: RowMenuItem) -> UIMenuElement {
        let image = item.systemImage.flatMap { UIImage(systemName: $0) }
        switch item.kind {
        case .action(let perform):
            var attributes: UIMenuElement.Attributes = []
            if item.isDestructive { attributes.insert(.destructive) }
            if item.isDisabled { attributes.insert(.disabled) }
            return UIAction(
                title: item.title,
                image: item.isChecked ? UIImage(systemName: "checkmark") : image,
                attributes: attributes
            ) { _ in perform() }
        case .submenu(let groups):
            return UIMenu(title: item.title, image: image, children: inline(groups))
        }
    }
}
#endif
