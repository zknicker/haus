// swift-tools-version: 6.2
import PackageDescription

let package = Package(
    name: "HausNova",
    platforms: [.macOS(.v26)],
    dependencies: [.package(path: "../ios-swift"), .package(path: "../../packages/haus-kit")],
    targets: [
        .target(name: "Bridge"),
        .target(name: "NovaClient", dependencies: [
            .product(name: "HausAppModel", package: "ios-swift"),
            .product(name: "HausTransport", package: "ios-swift"),
            .product(name: "HausModels", package: "ios-swift"),
        ]),
        .testTarget(name: "NovaClientTests", dependencies: ["NovaClient"]),
        .executableTarget(name: "Nova", dependencies: [
            "Bridge", "NovaClient",
            .product(name: "HausKit", package: "haus-kit"),
            .product(name: "HausModels", package: "ios-swift"),
        ]),
    ]
)
