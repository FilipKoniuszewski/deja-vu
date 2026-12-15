import ExpoModulesCore
import HealthKit

public final class WorkoutHeartModule: Module {
  private let store = HKHealthStore()

  public func definition() -> ModuleDefinition {
    Name("WorkoutHeart")
    AsyncFunction("read") { (id: String) async throws -> [[Double]] in
      try await WorkoutHeartReader.read(id: id, store: self.store)
    }
  }
}
