import Foundation

@MainActor
final class LocalServer {
    static let home = URL(string: "http://127.0.0.1:5184/")!

    static func isLocal(_ url: URL) -> Bool {
        url.scheme == home.scheme && url.host == home.host && url.port == home.port
            && url.user == nil && url.password == nil
    }

    private struct Failure: LocalizedError {
        let errorDescription: String?
        init(_ message: String) { errorDescription = message }
    }

    private final class NoRedirects: NSObject, URLSessionTaskDelegate {
        func urlSession(_ session: URLSession, task: URLSessionTask,
                        willPerformHTTPRedirection response: HTTPURLResponse,
                        newRequest request: URLRequest,
                        completionHandler: @escaping @Sendable (URLRequest?) -> Void) {
            completionHandler(nil)
        }
    }

    private let session: URLSession = {
        let config = URLSessionConfiguration.ephemeral
        config.timeoutIntervalForResource = 2
        config.urlCache = nil
        config.httpCookieStorage = nil
        return URLSession(configuration: config, delegate: NoRedirects(), delegateQueue: nil)
    }()
    private var child: Process?

    // Never send the WebView's session cookies to an unrecognized listener.
    private func ready() async throws -> Bool {
        let conflict = Failure("Another service is using port 5184. Free the port and try again.")
        do {
            let (data, response) = try await session.data(from: Self.home.appendingPathComponent("api/health"))
            guard (response as? HTTPURLResponse)?.statusCode == 200,
                  let json = try? JSONDecoder().decode([String: String].self, from: data),
                  json["service"] == "NEAR" else { throw conflict }

            let (page, root) = try await session.data(from: Self.home)
            guard (root as? HTTPURLResponse)?.statusCode == 200,
                  String(decoding: page, as: UTF8.self).contains(#"name="application-name" content="NEAR""#) else {
                throw Failure("The local NEAR interface is unavailable. Check the project and try again.")
            }
            return true
        } catch let error as URLError where error.code == .cannotConnectToHost {
            return false
        }
    }

    func start() async throws {
        if try await ready() { return }
        if child?.isRunning != true {
            let info = Bundle.main.infoDictionary
            guard let root = info?["NEARProject"] as? String,
                  let node = info?["NEARNode"] as? String,
                  let path = info?["NEARPath"] as? String,
                  FileManager.default.isExecutableFile(atPath: node),
                  FileManager.default.isReadableFile(atPath: root + "/start.mjs") else {
                throw Failure("NEAR can’t find Node.js or start.mjs. Rebuild the desktop app from the project folder.")
            }

            let process = Process()
            process.executableURL = URL(fileURLWithPath: node)
            process.currentDirectoryURL = URL(fileURLWithPath: root)
            process.arguments = [root + "/start.mjs"]
            var env = ProcessInfo.processInfo.environment
            env["PATH"] = path + ":" + (env["PATH"] ?? "/usr/bin:/bin")
            // The server exits when this pipe closes, even if the app crashes.
            env["NEAR_DESKTOP"] = "1"
            process.environment = env
            process.standardInput = Pipe()
            process.standardOutput = FileHandle.nullDevice
            try process.run()
            child = process
        }

        let deadline = ContinuousClock.now + .seconds(20)
        repeat {
            try await Task.sleep(for: .milliseconds(200))
            // start.mjs may have handed off to another instance during launch.
            if try await ready() { return }
            if child?.isRunning != true {
                throw Failure("The local server exited during startup. Check the project dependencies and run node start.mjs in Terminal for details.")
            }
        } while ContinuousClock.now < deadline
        stop()
        throw Failure("The local server didn’t respond within 20 seconds. Try again.")
    }

    func stop() {
        if let child, child.isRunning { child.terminate() }
        child = nil
    }
}
