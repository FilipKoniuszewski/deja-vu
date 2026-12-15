Pod::Spec.new do |s|
  s.name = 'WorkoutHeart'
  s.version = '1.0.0'
  s.summary = 'Read workout-linked heart rate series for Déjà Vu.'
  s.homepage = 'https://github.com/FilipKoniuszewski/deja-vu'
  s.license = { :type => 'Proprietary' }
  s.author = 'Déjà Vu'
  s.source = { :git => s.homepage + '.git' }
  s.platform = :ios, '16.4'
  s.swift_version = '5.9'
  s.static_framework = true
  s.source_files = '*.swift'
  s.frameworks = 'HealthKit'
  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
end
