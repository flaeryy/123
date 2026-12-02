type ActiveTimer = {
  deadline: number;
  duration: number;
  timeout: ReturnType<typeof setTimeout>;
};

export class TurnTimerManager {
  private timers = new Map<string, ActiveTimer>();

  start(roomCode: string, duration: number, onExpire: () => void): number {
    this.stop(roomCode);

    const deadline = Date.now() + duration * 1000;

    const timeout = setTimeout(() => {
      this.timers.delete(roomCode);
      onExpire();
    }, duration * 1000);

    this.timers.set(roomCode, {
      deadline,
      duration,
      timeout,
    });

    return deadline;
  }

  stop(roomCode: string): void {
    const timer = this.timers.get(roomCode);

    if (timer) {
      clearTimeout(timer.timeout);
      this.timers.delete(roomCode);
    }
  }

  getDeadline(roomCode: string): number | null {
    return this.timers.get(roomCode)?.deadline ?? null;
  }

  getDuration(roomCode: string): number | null {
    return this.timers.get(roomCode)?.duration ?? null;
  }

  isRunning(roomCode: string): boolean {
    return this.timers.has(roomCode);
  }
}
