import AppKit

// Keep the project mark inside the standard macOS icon margins at every scale.
let mark = NSImage(contentsOfFile: CommandLine.arguments[1])!
let folder = URL(fileURLWithPath: CommandLine.arguments[2])
for size in [16, 32, 128, 256, 512] {
    for scale in [1, 2] {
        let pixels = size * scale
        let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
                                      bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true,
                                      isPlanar: false, colorSpaceName: .deviceRGB,
                                      bytesPerRow: 0, bitsPerPixel: 0)!
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: bitmap)
        let side = CGFloat(pixels)
        let inset = (side * 0.098).rounded()
        let shadow = NSShadow()
        shadow.shadowColor = NSColor.black.withAlphaComponent(0.25)
        shadow.shadowBlurRadius = side * 0.024
        shadow.shadowOffset = NSSize(width: 0, height: -side * 0.012)
        shadow.set()
        mark.draw(in: NSRect(x: 0, y: 0, width: side, height: side).insetBy(dx: inset, dy: inset))
        NSGraphicsContext.restoreGraphicsState()
        let filename = "icon_\(size)x\(size)" + (scale == 2 ? "@2x" : "") + ".png"
        try bitmap.representation(using: .png, properties: [:])!.write(to: folder.appendingPathComponent(filename))
    }
}
