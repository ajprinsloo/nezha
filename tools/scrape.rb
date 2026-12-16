#!/usr/bin/env ruby
# Builds data/builds.json from the Elecfreaks wiki sources (Nezha Inventor's Kit).
#
# Reads the Markdown sources of the wiki (github.com/elecfreaks/learn.elecfreaks.com)
# and pulls out, per case: title, cover picture, parts picture, build-step pictures,
# wiring diagram, MakeCode link and result picture.
#
# Usage:  ruby tools/scrape.rb [folder-with-cached-md] [folder-with-downloaded-pictures]
# Both folders are optional; without them everything is fetched from the internet.
require "json"
require "open-uri"

RAW = "https://raw.githubusercontent.com/elecfreaks/learn.elecfreaks.com/main/i18n/en/" \
      "docusaurus-plugin-content-docs/current/microbit/building-blocks/nezha-inventors-kit/"
WIKI = "https://wiki.elecfreaks.com/en/microbit/building-blocks/nezha-inventors-kit/"
COUNT = 76

IMG = /!\[[^\]]*\]\((\S+?)\)/
HEAD = /^(\#{1,4})\s*(.*?)\s*$/
MAKECODE = %r{https://makecode\.microbit\.org/_[A-Za-z0-9]+}
LINK = /\[([^\]]+)\]\([^)]+\)/

# Words in a title that hint at what kind of build it is, for the filter chips.
TAGS = {
  "vehicles" => %w[car vehicle bus cart forklift motorcycle sweeper launch],
  "creatures" => %w[shrimp crab springtail crawler walking robot fighter tightrope],
  "lights" => %w[lamp light led dazzling colors],
  "music" => %w[music tone drum guitar volume],
  "home" => %w[fan dryer rack trash washing awning gate door clock wiper],
}

def load(i, cache)
  local = cache && File.join(cache, format("case_%02d.md", i))
  return File.read(local, encoding: "bom|utf-8") if local && File.exist?(local)
  url = RAW + format("Nezha_Inventor_s_kit_for_microbit_case_%02d.md", i)
  URI.open(url).read.force_encoding("utf-8").sub(/\A﻿/, "")
end

# Split Markdown into [heading_path, lines] chunks.
def sections(md)
  out = []
  path = []
  buf = []
  md.each_line do |line|
    line = line.chomp
    m = HEAD.match(line)
    if m
      out << [path.dup, buf]
      level = m[1].size
      path = path[0, level - 1]
      path << "" while path.size < level - 1
      path << m[2]
      buf = []
    else
      buf << line
    end
  end
  out << [path.dup, buf]
end

def clean_title(t)
  t = t.sub(/\A\s*case\s*\d+\s*[:：]?\s*/i, "").strip
  t = t.sub(/\A(The|A|An)\s+/, "")
  t[0].upcase + t[1..-1]
end

def parse(i, md)
  secs = sections(md)
  title = clean_title(secs[1] ? secs[1][0][0] : "Case #{i}")
  cover = parts = wiring = result = code = nil
  steps = []
  materials = []
  intro = ""
  secs.each do |path, lines|
    text = lines.join("\n")
    imgs = text.scan(IMG).flatten
    top = (path[1] || "").downcase
    sub = (path[-1] || "").downcase
    all = path.join(" / ").downcase
    if sub.include?("result")
      result ||= imgs.last
    elsif sub.include?("connection") || sub.include?("wiring")
      wiring ||= imgs.first
    elsif sub.include?("material")
      lines.each do |l|
        l = l.gsub(LINK, '\1').gsub("*", "").strip
        materials << l if !l.empty? && !l.start_with?("!") && l =~ /[×x]\s*(\d|n\b)/i
      end
    elsif all =~ /assembly|structure|build/
      label = ""
      lines.each do |l|
        u = l[IMG, 1]
        if u.nil?
          label = l.strip unless l.strip.empty?
        elsif parts.nil? && steps.empty? && label =~ /component|parts|list/i
          parts = u
        else
          steps << u
        end
      end
    elsif top.include?("introduction") || path.size <= 1
      cover ||= imgs.first
      if intro.empty?
        intro = lines.map(&:strip).reject { |l| l.empty? || l.start_with?("!") || l.start_with?("<") }
                     .join(" ").gsub(LINK, '\1')
      end
    elsif top.include?("makecode") || top.include?("programming")
      code = imgs.last if imgs.any?
    end
  end
  result ||= md.scan(IMG).flatten.select { |u| u.downcase.end_with?(".gif") }.last
  blob = " " + title.downcase.gsub(/[^a-z]+/, " ") + " "
  tags = TAGS.select { |_, words| words.any? { |w| blob.include?(" #{w}") } }.keys
  cover ||= result || wiring
  short = intro.split(/(?<=[.!?])\s+/).first(2).join(" ")
  short = short[0, 220].sub(/\s+\S*\z/, "") + "…" if short.size > 220
  level = steps.size <= 12 ? 1 : steps.size <= 25 ? 2 : 3
  {
    id: format("case-%02d", i),
    number: i,
    title: title,
    intro: short,
    level: level,
    tags: tags,
    cover: img(cover),
    parts: img(parts),
    materials: materials,
    steps: steps.map { |u| img(u) },
    wiring: img(wiring),
    code: img(code),
    result: img(result),
    makecode: md[MAKECODE],
    wiki: WIKI + format("Nezha_Inventor_s_kit_for_microbit_case_%02d", i),
  }
end

# Most pictures live in one folder; store only the file name for those to keep the data small.
IMAGE_BASE = "https://wiki-media-ef.oss-cn-hongkong.aliyuncs.com/i18n/en/docusaurus-plugin-content-docs/" \
             "current/microbit/building-blocks/nezha-inventors-kit/images/"

def img(u)
  u && u.start_with?(IMAGE_BASE) ? u[IMAGE_BASE.size..-1] : u
end

# ---------- pictures ----------
# The wiki's picture server refuses requests from other websites, so the app keeps its own copies
# in images/. Big PNGs are turned into JPEGs and big animations into a still picture (with macOS `sips`)
# so the whole set stays small enough for GitHub Pages and for an iPad to keep offline.
BIG_PNG = 150_000
BIG_GIF = 2_000_000

def shrink(path)
  return path unless system("which sips >/dev/null 2>&1")
  ext = File.extname(path).downcase
  size = File.size(path)
  return path unless (ext == ".png" && size > BIG_PNG) || (ext == ".gif" && size > BIG_GIF)
  out = path.sub(/\.(png|gif)\z/i, ".jpg")
  out = path.sub(/\.(png|gif)\z/i, "-#{ext[1..-1]}.jpg") if File.exist?(out)
  ok = system("sips", "-s", "format", "jpeg", "-s", "formatOptions", "82", path, "--out", out,
              out: File::NULL, err: File::NULL)
  return path unless ok && File.exist?(out)
  File.delete(path)
  out
end

def localize(builds, root, mirror)
  dir = File.join(root, "images")
  Dir.mkdir(dir) unless Dir.exist?(dir)
  map = {}
  names = builds.flat_map { |b| [b[:cover], b[:parts], b[:wiring], b[:code], b[:result]] + b[:steps] }.compact.uniq
  names.each_with_index do |name, i|
    url = name.start_with?("http") ? name : IMAGE_BASE + name
    file = File.basename(URI(url).path)
    done = Dir[File.join(dir, File.basename(file, ".*") + "{,-png,-gif}.*")].first
    if done
      map[name] = File.basename(done)
      next
    end
    dest = File.join(dir, file)
    cached = mirror && File.join(mirror, file)
    if cached && File.exist?(cached)
      File.binwrite(dest, File.binread(cached))
    else
      File.binwrite(dest, URI.open(url).read)
    end
    map[name] = File.basename(shrink(dest))
    print "\rpictures #{i + 1}/#{names.size}"
  end
  puts
  builds.each do |b|
    %i[cover parts wiring code result].each { |k| b[k] = map[b[k]] if b[k] }
    b[:steps] = b[:steps].map { |s| map[s] }
  end
end

cache = ARGV[0]
mirror = ARGV[1]
builds = (1..COUNT).map { |i| parse(i, load(i, cache)) }
root = File.expand_path("..", __dir__)
localize(builds, root, mirror)
data = File.join(root, "data")
Dir.mkdir(data) unless Dir.exist?(data)
File.write(File.join(data, "builds.json"),
           JSON.pretty_generate(kit: "Nezha Inventor's Kit", source: WIKI, imageBase: "images/", builds: builds))
builds.each do |b|
  puts format("%2d %2d steps parts=%s wire=%s mc=%s res=%s cover=%s %s %s", b[:number], b[:steps].size,
              b[:parts] ? "y" : "-", b[:wiring] ? "y" : "-", b[:makecode] ? "y" : "-",
              b[:result] ? "y" : "-", b[:cover] ? "y" : "-", b[:title], b[:tags].inspect)
end
