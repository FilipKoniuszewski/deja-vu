# Reapply after Expo prebuild. Change only the app target, never the Pods.
require "xcodeproj"
require "fileutils"
require "json"

Dir.chdir(File.expand_path("../ios", __dir__)) do
  project = Xcodeproj::Project.open("DejaVu.xcodeproj")
  app = project.targets.fetch(0)
  abort "Unexpected target" unless app.name == "DejaVu"
  base = Xcodeproj::Plist.read_from_path("DejaVu/Info.plist")
  icon = "DejaVu/Images.xcassets/DevIcon.appiconset"
  FileUtils.mkdir_p(icon)
  FileUtils.cp("../assets/brand/dev-icon.png", "#{icon}/dev-icon.png")
  File.write("#{icon}/Contents.json", JSON.pretty_generate({
    images: [{ filename: "dev-icon.png", idiom: "universal", platform: "ios", size: "1024x1024" }],
    info: { version: 1, author: "expo" }
  }))
  app.build_configurations.each do |config|
    next unless %w[Debug Release].include?(config.name)
    dev = config.name == "Debug"
    id = dev ? "com.dejavu.endurance.dev" : "com.dejavu.endurance"
    info = base.merge(
      "CFBundleDisplayName" => dev ? "Deja Vu Dev" : "Deja Vu",
      "CFBundleURLTypes" => [{ "CFBundleURLSchemes" => dev ? [id, "exp+deja-vu"] : [id] }]
    )
    path = "DejaVu/Info#{config.name}.plist"
    Xcodeproj::Plist.write_to_path(info, path)
    config.build_settings.merge!(
      "PRODUCT_BUNDLE_IDENTIFIER" => id,
      "ASSETCATALOG_COMPILER_APPICON_NAME" => dev ? "DevIcon" : "AppIcon",
      "INFOPLIST_FILE" => path
    )
  end
  project.save
end
