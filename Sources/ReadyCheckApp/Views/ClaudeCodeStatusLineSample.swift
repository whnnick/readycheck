import Darwin
import Foundation

struct ClaudeCodeStatusLineSample: Decodable, Sendable {
    struct Window: Decodable, Sendable {
        let remainingPercent: Double
        let resetsAt: TimeInterval
    }

    enum Period: String, CaseIterable {
        case fiveHour = "five_hour"
        case sevenDay = "seven_day"
    }

    enum Reading: Equatable {
        case current(Double, Date)
        case missing
        case expired
        case stale

        var ratio: Double? {
            guard case let .current(ratio, _) = self else { return nil }
            return ratio
        }
    }

    let sampledAt: TimeInterval
    let windows: [String: Window]

    static func decode(_ data: Data) throws -> Self {
        let decoder = JSONDecoder()
        decoder.keyDecodingStrategy = .convertFromSnakeCase
        return try decoder.decode(Self.self, from: data)
    }

    func reading(_ period: Period, now: Date) -> Reading {
        guard let window = windows[period.rawValue], (0...100).contains(window.remainingPercent) else { return .missing }
        let timestamp = now.timeIntervalSince1970
        guard window.resetsAt > timestamp else { return .expired }
        guard (0...300).contains(timestamp - sampledAt) else { return .stale }
        return .current(window.remainingPercent / 100, Date(timeIntervalSince1970: window.resetsAt))
    }
}

extension ClaudeCodeStatusLineSample {
    func shifted(by interval: TimeInterval) -> Self {
        Self(sampledAt: sampledAt + interval, windows: windows.mapValues {
            Window(remainingPercent: $0.remainingPercent, resetsAt: $0.resetsAt + interval)
        })
    }

    // The probe publishes by replacing the file. Open its current path for each read.
    static func readLocalFile(at url: URL) -> Self? {
        let maximumBytes = 16_384
        guard url.isFileURL else { return nil }
        let descriptor = open(url.path, O_RDONLY | O_CLOEXEC | O_NOFOLLOW | O_NONBLOCK)
        guard descriptor >= 0 else { return nil }
        let file = FileHandle(fileDescriptor: descriptor, closeOnDealloc: true)
        defer { try? file.close() }

        var metadata = stat()
        guard fstat(descriptor, &metadata) == 0,
              (metadata.st_mode & mode_t(S_IFMT)) == mode_t(S_IFREG),
              (1...Int64(maximumBytes)).contains(metadata.st_size),
              let data = try? file.read(upToCount: maximumBytes + 1),
              data.count <= maximumBytes else { return nil }
        return try? decode(data)
    }
}
