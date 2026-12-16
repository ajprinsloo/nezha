#!/usr/bin/env ruby
# Draws the app icon (a red 2x2 brick on yellow) as PNGs, with no extra gems.
# Usage: ruby tools/make_icons.rb
require "zlib"

BG = [255, 204, 51]
BRICK = [255, 90, 95]
SHADE = [214, 60, 70]
STUD = [255, 128, 132]

def rrect?(x, y, x0, y0, x1, y1, r)
  return false if x < x0 || x > x1 || y < y0 || y > y1
  cx = x.clamp(x0 + r, x1 - r)
  cy = y.clamp(y0 + r, y1 - r)
  (x - cx)**2 + (y - cy)**2 <= r * r
end

def color_at(u, v)
  # u, v in 0..1
  return SHADE if rrect?(u, v, 0.20, 0.25, 0.80, 0.83, 0.07) && !rrect?(u, v, 0.20, 0.20, 0.80, 0.78, 0.07)
  if rrect?(u, v, 0.20, 0.20, 0.80, 0.78, 0.07)
    [[0.35, 0.35], [0.65, 0.35], [0.35, 0.63], [0.65, 0.63]].each do |sx, sy|
      d = Math.hypot(u - sx, v - sy)
      return STUD if d <= 0.095 && Math.hypot(u - sx + 0.012, v - sy + 0.012) <= 0.095
      return SHADE if d <= 0.105
    end
    return BRICK
  end
  BG
end

def png(size, path)
  ss = 4
  rows = (0...size).map do |y|
    row = "\0".b
    (0...size).each do |x|
      acc = [0, 0, 0]
      ss.times do |j|
        ss.times do |i|
          c = color_at((x + (i + 0.5) / ss) / size, (y + (j + 0.5) / ss) / size)
          3.times { |k| acc[k] += c[k] }
        end
      end
      row << acc.map { |a| (a / (ss * ss)).round }.pack("C3")
    end
    row
  end
  chunk = ->(type, data) { [data.bytesize].pack("N") + type + data + [Zlib.crc32(type + data)].pack("N") }
  out = "\x89PNG\r\n\x1a\n".b
  out << chunk.call("IHDR", [size, size, 8, 2, 0, 0, 0].pack("NNCCCCC"))
  out << chunk.call("IDAT", Zlib::Deflate.deflate(rows.join, 9))
  out << chunk.call("IEND", "")
  File.binwrite(path, out)
end

dir = File.expand_path("../icons", __dir__)
{ "icon-192.png" => 192, "icon-512.png" => 512, "apple-touch-icon.png" => 180 }.each do |name, size|
  png(size, File.join(dir, name))
  puts "#{name} #{size}px"
end
