import Foundation
import HealthKit

enum WorkoutHeartReader {
  enum ReadError: Error { case workoutUnavailable, incompleteSeries }

  // Milliseconds since epoch, end milliseconds and bpm. Never return HealthKit metadata.
  static func read(id: String, store: HKHealthStore) async throws -> [[Double]] {
    guard let uuid = UUID(uuidString: id) else { throw ReadError.workoutUnavailable }
    let workouts = HKSampleQueryDescriptor(
      predicates: [.workout(HKQuery.predicateForObject(with: uuid))],
      sortDescriptors: [], limit: 1
    )
    guard let workout = try await workouts.result(for: store).first else {
      throw ReadError.workoutUnavailable
    }

    let type = HKQuantityType(.heartRate)
    let query = HKSampleQueryDescriptor(
      predicates: [.quantitySample(type: type, predicate: HKQuery.predicateForObjects(from: workout))],
      sortDescriptors: []
    )
    let unit = HKUnit.count().unitDivided(by: .minute())
    var readings: [[Double]] = []
    func append(_ start: Date, _ end: Date, _ value: HKQuantity) {
      readings.append([(start.timeIntervalSince1970 * 1000).rounded(),
                       (end.timeIntervalSince1970 * 1000).rounded(),
                       value.doubleValue(for: unit)])
    }

    for sample in try await query.result(for: store) {
      try Task.checkCancellation()
      if sample.count == 1 {
        append(sample.startDate, sample.endDate, sample.quantity)
        continue
      }
      // A series parent is a container, never an additional HR reading.
      let detail = HKQuantitySeriesSampleQueryDescriptor(
        predicate: .quantitySample(type: type, predicate: HKQuery.predicateForObject(with: sample.uuid))
      )
      let before = readings.count
      for try await item in detail.results(for: store) {
        append(item.dateInterval.start, item.dateInterval.end, item.quantity)
      }
      guard readings.count > before else { throw ReadError.incompleteSeries }
    }
    return readings
  }
}
