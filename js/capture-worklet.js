// Processeur audio : renvoie les échantillons bruts du micro (canal 0) par paquets d'environ 46 ms.
class CaptureCoachVoix extends AudioWorkletProcessor {
  constructor() { super(); this.tampon = new Float32Array(2048); this.n = 0; }
  process(entrees) {
    const c = entrees[0] && entrees[0][0];
    if (c) {
      for (let i = 0; i < c.length; i++) {
        this.tampon[this.n++] = c[i];
        if (this.n === this.tampon.length) { this.port.postMessage(this.tampon.slice(0)); this.n = 0; }
      }
    }
    return true;
  }
}
registerProcessor("capture-coach-voix", CaptureCoachVoix);
