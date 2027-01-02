// Wake the meter on the audio rendering clock when background timers slow.
// No microphone samples leave this node. Its single output remains silent.
class HabitatPulse extends AudioWorkletProcessor {
  constructor(){
    super();
    this.nextFrame = currentFrame;
  }
  process(){
    if(currentFrame >= this.nextFrame){
      this.nextFrame = currentFrame + Math.round(sampleRate * .08);
      this.port.postMessage(currentTime);
    }
    return true;
  }
}
registerProcessor('habitat-pulse', HabitatPulse);
