// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "HausMetal",
    platforms: [.macOS(.v26)],
    dependencies: [.package(path: "../../apps/ios-swift")],
    targets: [
        .target(name: "Bridge"),
        .executableTarget(name: "Lab", dependencies: [
            "Bridge",
            .product(name: "HausTransport", package: "ios-swift"),
            .product(name: "HausModels", package: "ios-swift"),
        ]),
    ]
)
