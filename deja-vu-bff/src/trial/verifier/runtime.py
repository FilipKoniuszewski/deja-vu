"""Cooperative macOS resource limits for short MLX training batches."""

import json
import subprocess
import time

import psutil

MIB = 1024**2


class Budget:
    def __init__(self, path):
        self.path = path
        self.process = psutil.Process()
        self.start_swap = psutil.swap_memory().used
        self.last = 0

    def check(self, phase, mlx, force=False):
        now = time.monotonic()
        if not force and now - self.last < 1:
            return
        self.last = now
        pressure = int(
            subprocess.check_output(
                ["sysctl", "-n", "kern.memorystatus_vm_pressure_level"]
            )
        )
        battery = psutil.sensors_battery()
        used = psutil.swap_memory().used
        sample = {
            "at": time.time(),
            "phase": phase,
            "pressure": pressure,
            "swap": round(used / MIB),
            "delta": round((used - self.start_swap) / MIB),
            "rss": round(self.process.memory_info().rss / MIB),
            "mlx_peak": round(mlx.get_peak_memory() / MIB),
            "mlx_active": round(mlx.get_active_memory() / MIB),
            "mlx_cache": round(mlx.get_cache_memory() / MIB),
            "battery": battery.percent if battery else None,
        }
        with self.path.open("a") as out:
            print(json.dumps(sample), file=out)
        if pressure not in (1, 2) or sample["delta"] > (192 if pressure == 2 else 512):
            print("Waiting for memory recovery", sample, flush=True)
            raise SystemExit(75)
        if sample["mlx_peak"] > 2048:
            raise SystemExit(f"Stopped for memory pressure: {sample}")
        if battery and not battery.power_plugged:
            print("Waiting for AC power", flush=True)
            raise SystemExit(75)

    def yield_gpu(self, start, phase, mlx):
        # Give foreground work a turn, including between evaluation batches.
        elapsed = time.monotonic() - start
        self.check(phase, mlx)
        time.sleep(min(elapsed * 0.25, 0.25))
