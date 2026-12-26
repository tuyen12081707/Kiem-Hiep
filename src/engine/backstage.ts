/** Nhịp cho tab đang ẩn: trình duyệt ngừng vẽ và bóp đồng hồ của trang, còn đồng hồ trong Worker vẫn chạy đều. */
export class Backstage {
  private worker: Worker | null = null;
  private last = 0;
  constructor(private readonly step: (dt: number) => void) {}
  get running(): boolean { return this.worker !== null; }
  start(): void {
    if (this.worker) return;
    try {
      const url = URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }));
      this.worker = new Worker(url); URL.revokeObjectURL(url);
    } catch { return; }
    this.last = performance.now();
    this.worker.onmessage = () => { const now = performance.now(), dt = (now - this.last) / 1000; this.last = now; if (document.hidden) this.step(dt); };
  }
  stop(): void { this.worker?.terminate(); this.worker = null; }
}
