import type {Condition} from './world'
/** Synthesized environment audio. Only starts after a user gesture. No microphone, media or network. */
export class PlazaSound {
 private ctx:AudioContext|null=null
 private gain:GainNode|null=null
 private rain:GainNode|null=null
 private rainSource:AudioBufferSourceNode|null=null
 private windSource:AudioBufferSourceNode|null=null
 private volume=.36
 async start(){if(this.ctx){await this.ctx.resume();return}
  const c=new AudioContext();this.ctx=c;await c.resume()
  const master=c.createGain();master.gain.value=this.volume;master.connect(c.destination);this.gain=master
  const buf=c.createBuffer(1,c.sampleRate*3,c.sampleRate),samples=buf.getChannelData(0);for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
  const wind=c.createBufferSource(),filter=c.createBiquadFilter(),w=c.createGain();wind.buffer=buf;wind.loop=true;filter.type='lowpass';filter.frequency.value=170;w.gain.value=.09;wind.connect(filter).connect(w).connect(master);wind.start();this.windSource=wind
  const rain=c.createBufferSource(),rf=c.createBiquadFilter(),rg=c.createGain();rain.buffer=buf;rain.loop=true;rf.type='highpass';rf.frequency.value=1700;rg.gain.value=0;rain.connect(rf).connect(rg).connect(master);rain.start();this.rain=rg;this.rainSource=rain
 }
 setVolume(v:number){this.volume=v;if(this.ctx&&this.gain)this.gain.gain.setTargetAtTime(v,this.ctx.currentTime,.08)}
 setCondition(c:Condition,interior:boolean){if(this.ctx&&this.rain)this.rain.gain.setTargetAtTime(c==='rain'?(interior?.035:.22):0,this.ctx.currentTime,.2)}
 step(){const c=this.ctx,g=this.gain;if(!c||!g||c.state!=='running')return
  const n=Math.floor(c.sampleRate*.16),b=c.createBuffer(1,n,c.sampleRate),d=b.getChannelData(0);for(let i=0;i<n;i++)d[i]=(Math.random()*2-1)*Math.exp(-i/n*6)
  const s=c.createBufferSource(),f=c.createBiquadFilter(),a=c.createGain();s.buffer=b;f.type='lowpass';f.frequency.value=610+Math.random()*200;a.gain.value=.22;s.connect(f).connect(a).connect(g);s.start();s.onended=()=>{s.disconnect();f.disconnect();a.disconnect()}
 }
 pause(){void this.ctx?.suspend()}
 close(){this.windSource?.stop();this.rainSource?.stop();void this.ctx?.close();this.ctx=null;this.gain=null;this.rain=null}
}
