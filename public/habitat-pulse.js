// Compute one local RMS reading per 80 ms of audio. Never send waveform
// samples to the page or copy them to the silent output.
class HabitatMeter extends AudioWorkletProcessor {
  constructor(){
    super();
    this.window=Math.round(sampleRate*.08);
    this.count=0;
    this.energy=0;
    this.valid=true;
  }
  process(inputs,outputs){
    const channel=inputs[0]?.[0];
    const size=outputs[0][0].length;
    if(!channel)this.valid=false;
    for(let i=0;i<size;i++){
      const value=channel?.[i]??0;
      this.energy+=value*value;
      if(++this.count===this.window){
        const level=this.valid&&this.energy>0?1000*Math.sqrt(this.energy/this.count):null;
        this.port.postMessage({end:(currentFrame+i+1)/sampleRate,level});
        this.energy=0;
        this.count=0;
        this.valid=!!channel;
      }
    }
    return true;
  }
}
registerProcessor('habitat-meter',HabitatMeter);
