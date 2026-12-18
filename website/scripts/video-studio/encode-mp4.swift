import Foundation
import AVFoundation
import CoreGraphics
import CoreVideo
import CoreMedia
import ImageIO

// Encodes numbered JPEG/PNG frames + optional WAV audio into a web-optimized H.264 + AAC MP4.
// Usage: encode-mp4 <framesDir> <outputMp4> <width> <height> <fps> <bitrateBps> [audioWav]

func fail(_ message: String) -> Never {
    fputs("error: \(message)\n", stderr)
    exit(1)
}

guard CommandLine.arguments.count >= 7 else {
    fail("Usage: encode-mp4 <framesDir> <outputMp4> <width> <height> <fps> <bitrateBps> [audioWav]")
}

let framesDir = CommandLine.arguments[1]
let outputPath = CommandLine.arguments[2]
guard let width = Int(CommandLine.arguments[3]),
      let height = Int(CommandLine.arguments[4]),
      let fps = Int32(CommandLine.arguments[5]),
      let bitrate = Int(CommandLine.arguments[6]) else {
    fail("Invalid numeric arguments")
}
let audioPath = CommandLine.arguments.count >= 8 && !CommandLine.arguments[7].isEmpty
    ? CommandLine.arguments[7]
    : nil

let fm = FileManager.default
guard let rawFiles = try? fm.contentsOfDirectory(atPath: framesDir) else {
    fail("Cannot list frames directory: \(framesDir)")
}
let frameFiles = rawFiles
    .filter { $0.hasPrefix("frame_") && ($0.hasSuffix(".jpg") || $0.hasSuffix(".png")) }
    .sorted()

guard !frameFiles.isEmpty else {
    fail("No frame_*.jpg or frame_*.png files found in \(framesDir)")
}

let outputURL = URL(fileURLWithPath: outputPath)
try? fm.createDirectory(at: outputURL.deletingLastPathComponent(), withIntermediateDirectories: true)
if fm.fileExists(atPath: outputPath) {
    try? fm.removeItem(at: outputURL)
}

guard let writer = try? AVAssetWriter(outputURL: outputURL, fileType: .mp4) else {
    fail("Failed to create AVAssetWriter for \(outputPath)")
}
writer.shouldOptimizeForNetworkUse = true

let videoSettings: [String: Any] = [
    AVVideoCodecKey: AVVideoCodecType.h264,
    AVVideoWidthKey: width,
    AVVideoHeightKey: height,
    AVVideoColorPropertiesKey: [
        AVVideoColorPrimariesKey: AVVideoColorPrimaries_ITU_R_709_2,
        AVVideoTransferFunctionKey: AVVideoTransferFunction_ITU_R_709_2,
        AVVideoYCbCrMatrixKey: AVVideoYCbCrMatrix_ITU_R_709_2,
    ],
    AVVideoCompressionPropertiesKey: [
        AVVideoAverageBitRateKey: bitrate,
        AVVideoMaxKeyFrameIntervalKey: Int(fps) * 2,
        AVVideoProfileLevelKey: AVVideoProfileLevelH264HighAutoLevel,
        AVVideoAllowFrameReorderingKey: true,
        AVVideoExpectedSourceFrameRateKey: Int(fps),
    ],
]

let videoInput = AVAssetWriterInput(mediaType: .video, outputSettings: videoSettings)
videoInput.expectsMediaDataInRealTime = false

let pixelBufferAttrs: [String: Any] = [
    kCVPixelBufferPixelFormatTypeKey as String: Int(kCVPixelFormatType_32BGRA),
    kCVPixelBufferWidthKey as String: width,
    kCVPixelBufferHeightKey as String: height,
    kCVPixelBufferCGImageCompatibilityKey as String: true,
    kCVPixelBufferCGBitmapContextCompatibilityKey as String: true,
]

let adaptor = AVAssetWriterInputPixelBufferAdaptor(
    assetWriterInput: videoInput,
    sourcePixelBufferAttributes: pixelBufferAttrs
)

guard writer.canAdd(videoInput) else { fail("Cannot add video input") }
writer.add(videoInput)

var audioReader: AVAssetReader?
var audioReaderOutput: AVAssetReaderTrackOutput?
var audioWriterInput: AVAssetWriterInput?

if let audioPath = audioPath, fm.fileExists(atPath: audioPath) {
    let audioURL = URL(fileURLWithPath: audioPath)
    let audioAsset = AVURLAsset(url: audioURL)
    let sem = DispatchSemaphore(value: 0)
    var audioTracks: [AVAssetTrack] = []
    audioAsset.loadTracks(withMediaType: .audio) { tracks, _ in
        audioTracks = tracks ?? []
        sem.signal()
    }
    sem.wait()

    if let track = audioTracks.first {
        guard let reader = try? AVAssetReader(asset: audioAsset) else {
            fail("Cannot create AVAssetReader for audio: \(audioPath)")
        }
        let readSettings: [String: Any] = [
            AVFormatIDKey: kAudioFormatLinearPCM,
            AVLinearPCMBitDepthKey: 16,
            AVLinearPCMIsBigEndianKey: false,
            AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsNonInterleaved: false,
            AVSampleRateKey: 48000,
            AVNumberOfChannelsKey: 2,
        ]
        let output = AVAssetReaderTrackOutput(track: track, outputSettings: readSettings)
        output.alwaysCopiesSampleData = false
        guard reader.canAdd(output) else { fail("Cannot add audio reader output") }
        reader.add(output)

        let writeSettings: [String: Any] = [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVSampleRateKey: 48000,
            AVNumberOfChannelsKey: 2,
            AVEncoderBitRateKey: 128_000,
        ]
        let aInput = AVAssetWriterInput(mediaType: .audio, outputSettings: writeSettings)
        aInput.expectsMediaDataInRealTime = false
        guard writer.canAdd(aInput) else { fail("Cannot add audio writer input") }
        writer.add(aInput)

        audioReader = reader
        audioReaderOutput = output
        audioWriterInput = aInput
    }
}

guard writer.startWriting() else {
    fail("writer.startWriting failed: \(writer.error?.localizedDescription ?? "unknown")")
}
writer.startSession(atSourceTime: .zero)

let colorSpace = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()
let bitmapInfo = CGBitmapInfo.byteOrder32Little.rawValue | CGImageAlphaInfo.premultipliedFirst.rawValue

guard let pool = adaptor.pixelBufferPool else {
    fail("Missing pixelBufferPool")
}

let group = DispatchGroup()

group.enter()
let videoQueue = DispatchQueue(label: "tango.video.encode")
var frameIndex = 0
videoInput.requestMediaDataWhenReady(on: videoQueue) {
    while videoInput.isReadyForMoreMediaData {
        if frameIndex >= frameFiles.count {
            videoInput.markAsFinished()
            group.leave()
            return
        }
        autoreleasepool {
            let fileURL = URL(fileURLWithPath: framesDir).appendingPathComponent(frameFiles[frameIndex])
            guard let src = CGImageSourceCreateWithURL(fileURL as CFURL, nil),
                  let cgImage = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
                fail("Failed to decode frame: \(frameFiles[frameIndex])")
            }
            var pxBufOpt: CVPixelBuffer?
            let status = CVPixelBufferPoolCreatePixelBuffer(kCFAllocatorDefault, pool, &pxBufOpt)
            guard status == kCVReturnSuccess, let pxBuf = pxBufOpt else {
                fail("CVPixelBufferPoolCreatePixelBuffer failed: \(status)")
            }
            CVPixelBufferLockBaseAddress(pxBuf, [])
            if let base = CVPixelBufferGetBaseAddress(pxBuf),
               let ctx = CGContext(
                   data: base,
                   width: width,
                   height: height,
                   bitsPerComponent: 8,
                   bytesPerRow: CVPixelBufferGetBytesPerRow(pxBuf),
                   space: colorSpace,
                   bitmapInfo: bitmapInfo
               ) {
                ctx.interpolationQuality = .high
                ctx.draw(cgImage, in: CGRect(x: 0, y: 0, width: width, height: height))
            }
            CVPixelBufferUnlockBaseAddress(pxBuf, [])

            let pts = CMTime(value: CMTimeValue(frameIndex), timescale: fps)
            if !adaptor.append(pxBuf, withPresentationTime: pts) {
                fail("adaptor.append failed at frame \(frameIndex): \(writer.error?.localizedDescription ?? "unknown")")
            }
            frameIndex += 1
        }
    }
}

if let reader = audioReader, let readerOut = audioReaderOutput, let aInput = audioWriterInput {
    guard reader.startReading() else {
        fail("audioReader.startReading failed: \(reader.error?.localizedDescription ?? "unknown")")
    }
    group.enter()
    let audioQueue = DispatchQueue(label: "tango.audio.encode")
    let maxDuration = CMTime(value: CMTimeValue(frameFiles.count), timescale: fps)
    aInput.requestMediaDataWhenReady(on: audioQueue) {
        while aInput.isReadyForMoreMediaData {
            if let sample = readerOut.copyNextSampleBuffer() {
                let pts = CMSampleBufferGetPresentationTimeStamp(sample)
                if pts >= maxDuration {
                    aInput.markAsFinished()
                    reader.cancelReading()
                    group.leave()
                    return
                }
                if !aInput.append(sample) {
                    aInput.markAsFinished()
                    reader.cancelReading()
                    group.leave()
                    return
                }
            } else {
                aInput.markAsFinished()
                group.leave()
                return
            }
        }
    }
}

group.wait()

let finishSem = DispatchSemaphore(value: 0)
writer.finishWriting {
    finishSem.signal()
}
finishSem.wait()

if writer.status != .completed {
    fail("writer failed with status \(writer.status.rawValue): \(writer.error?.localizedDescription ?? "unknown")")
}

let attrs = try? fm.attributesOfItem(atPath: outputPath)
let sizeBytes = (attrs?[.size] as? NSNumber)?.int64Value ?? 0
let sizeMB = Double(sizeBytes) / (1024.0 * 1024.0)
print(String(format: "encoded %@ (%d frames @ %dfps, %.2f MB)", outputURL.lastPathComponent, frameFiles.count, fps, sizeMB))
