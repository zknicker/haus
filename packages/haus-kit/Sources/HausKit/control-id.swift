/// The renderer and AppKit use the same serialized identity. Labels and frame indices are presentation.
public struct KitControlID: Hashable {
    public let rawValue: String

    public init(_ action: Int32, role: Int32 = 0, value: Int32 = 0) {
        rawValue = "\(action)/\(role)/\(value)"
    }

    public init(_ action: Int32, entity: String) {
        rawValue = "\(action)/entity/\(entity)"
    }
}
