import HausModels
import SwiftUI
import WidgetKit

@main
struct HausWidgetsBundle: WidgetBundle {
    var body: some Widget {
        MyTasksWidget()
    }
}

/// The reader's followed active Tasks, the ones that need them first
/// (specs/ios-widgets.md).
struct MyTasksWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WidgetSnapshot.myTasksKind, provider: MyTasksTimeline()) { entry in
            MyTasksWidgetView(entry: entry)
        }
        .configurationDisplayName("My Tasks")
        .description("The Tasks you follow, with the ones that need you first.")
        .supportedFamilies([
            .systemSmall, .systemMedium, .systemLarge,
            .accessoryInline, .accessoryCircular, .accessoryRectangular,
        ])
    }
}
