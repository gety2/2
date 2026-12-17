export class Loader {
  private readonly el = document.getElementById('loader')!;
  private readonly bar = this.el.querySelector('i') as HTMLElement;
  private readonly pb = this.el.querySelector('[role=progressbar]') as HTMLElement;

  set(f: number): void {
    const v = Math.max(0, Math.min(1, f));
    this.bar.style.transform = `scaleX(${v})`;
    this.pb.setAttribute('aria-valuenow', String(Math.round(v * 100)));
  }

  hide(): Promise<void> {
    this.set(1);
    return new Promise((res) => {
      setTimeout(() => {
        this.el.classList.add('gone');
        res();
      }, 180);
    });
  }
}
