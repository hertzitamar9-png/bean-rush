/** DOM-based heads-up display: timer, course name, checkpoints, toasts and results. */

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const rest = seconds - minutes * 60;
  return `${minutes}:${rest.toFixed(1).padStart(4, '0')}`;
}

export class HUD {
  private readonly timerEl: HTMLElement;
  private readonly toastEl: HTMLElement;
  private readonly checkpointEl: HTMLElement;
  private readonly resultEl: HTMLElement;
  private readonly resultTimeEl: HTMLElement;

  private toastRemaining = 0;
  private lastTimeText = '';

  constructor(root: HTMLElement, courseName: string, checkpointCount: number) {
    root.innerHTML = `
      <div class="hud">
        <div class="hud-top">
          <div class="hud-chip hud-timer">0:00.0</div>
          <div class="hud-chip hud-course">${courseName}</div>
          <div class="hud-chip hud-checkpoint">CP 0/${checkpointCount}</div>
        </div>
        <div class="hud-toast"></div>
        <div class="hud-hint">
          <kbd>WASD</kbd> move · <kbd>Space</kbd> jump · <kbd>Shift</kbd> dive · drag to look · <kbd>R</kbd> restart
        </div>
        <div class="hud-result hidden">
          <div class="result-card">
            <div class="result-title">QUALIFIED!</div>
            <div class="result-time">0:00.0</div>
            <div class="result-sub">Press R to run it back</div>
          </div>
        </div>
      </div>`;

    this.timerEl = root.querySelector<HTMLElement>('.hud-timer')!;
    this.toastEl = root.querySelector<HTMLElement>('.hud-toast')!;
    this.checkpointEl = root.querySelector<HTMLElement>('.hud-checkpoint')!;
    this.resultEl = root.querySelector<HTMLElement>('.hud-result')!;
    this.resultTimeEl = root.querySelector<HTMLElement>('.result-time')!;
  }

  update(dt: number): void {
    if (this.toastRemaining > 0) {
      this.toastRemaining -= dt;
      if (this.toastRemaining <= 0) this.toastEl.classList.remove('visible');
    }
  }

  setTime(seconds: number): void {
    const text = formatTime(seconds);
    if (text !== this.lastTimeText) {
      this.timerEl.textContent = text;
      this.lastTimeText = text;
    }
  }

  setCheckpoint(current: number, total: number): void {
    this.checkpointEl.textContent = `CP ${current}/${total}`;
  }

  toast(message: string, duration = 1.8): void {
    this.toastEl.textContent = message;
    this.toastEl.classList.add('visible');
    this.toastRemaining = duration;
  }

  showResult(seconds: number): void {
    this.resultTimeEl.textContent = formatTime(seconds);
    this.resultEl.classList.remove('hidden');
  }

  hideResult(): void {
    this.resultEl.classList.add('hidden');
  }
}
