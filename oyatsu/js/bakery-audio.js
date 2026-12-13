// Original six-eight bakery tune. Schedule ahead against the audio clock.
const bars = [
  [48,55,64,67,72,71,67], [45,52,60,64,69,67,64],
  [53,57,65,69,72,74,72], [43,55,62,67,71,69,67],
  [48,55,64,67,76,74,72], [41,53,60,65,69,67,65],
  [43,55,62,65,67,71,74], [48,55,60,64,72,67,64]
];
let ctx, master, timer, step=0, next=0, playing=false;
export let audible=!new URLSearchParams(location.search).has('silent');
const reactions=[['ei_04'],['uhaai_01'],['uwaai_01','yattaa_01'],['yattaa_05'],['yattadaiseikou_01']];
const baking=['ureshii_02','yokatta_01'];
const previous=new Map();
function pick(group){
  const choices=group.length>1?group.filter(name=>name!==previous.get(group)):group;
  const name=choices[Math.floor(Math.random()*choices.length)];
  previous.set(group,name);
  return name;
}
const materials=['melon','croissant','rice','donut','sara'];
const samples=new Map(), voices=new Set();
const results=['result-clear','result-miss'];
function audioPath(name){
  if(results.includes(name))return name;
  return (materials.includes(name)?'fx-':'ami-')+name;
}
const files=[...results,...reactions.flat(),...baking,...materials].map(name=>fetch('assets/bakery/'+audioPath(name)+'.mp3'+(name==='result-miss'?'?v=hau14':'')).then(async response=>{
  if(!response.ok)return null;
  return [name,await response.arrayBuffer()];
}).catch(()=>null));
function loadSamples(){
  files.forEach(async file=>{
    const item=await file;if(!item)return;
    try{samples.set(item[0],await ctx.decodeAudioData(item[1]));}catch{}
  });
}
function stopVoices(){
  for(const source of voices)source.stop();
  voices.clear();
}
function sample(name,time,volume,voice=false){
  const buffer=samples.get(name);
  if(!buffer)return 0;
  const src=ctx.createBufferSource(),gain=ctx.createGain();src.buffer=buffer;gain.gain.value=volume;
  src.connect(gain).connect(master);
  if(voice)voices.add(src);
  src.onended=()=>{voices.delete(src);src.disconnect();gain.disconnect();};
  src.start(time);return buffer.duration;
}
function note(midi, time, length, level, shape='sine', glide=0){
  if(!ctx||!audible||!playing)return;
  const osc=ctx.createOscillator(), env=ctx.createGain();
  osc.type=shape;const hz=440*2**((midi-69)/12);
  osc.frequency.setValueAtTime(hz,time);
  if(glide)osc.frequency.exponentialRampToValueAtTime(hz*2**(glide/12),time+length*.7);
  env.gain.setValueAtTime(.0001,time);env.gain.exponentialRampToValueAtTime(level,time+.012);
  env.gain.exponentialRampToValueAtTime(.0001,time+length);
  osc.connect(env).connect(master);osc.start(time);osc.stop(time+length+.01);
  osc.onended=()=>{osc.disconnect();env.disconnect();};
}
function schedule(){
  if(!ctx||ctx.state!=='running'||!audible||!playing)return;
  next=Math.max(next,ctx.currentTime+.015);
  while(next<ctx.currentTime+.16){
    const beat=step%6, chord=bars[Math.floor(step/6)%bars.length];
    if(!beat)note(chord[0],next,.53,.095,'triangle');
    if(beat===2||beat===4){note(chord[1],next,.24,.04,'triangle');note(chord[2],next+.014,.29,.044);}
    if([0,2,3,5].includes(beat)){
      const pitch=chord[3+[0,2,3,5].indexOf(beat)];
      note(pitch,next,.35,.08);note(pitch+12,next,.1,.014);
    }
    next+=.224;step++;
  }
}
function sync(){
  if(!playing||!audible){stopVoices();clearInterval(timer);timer=null;if(ctx)ctx.suspend().catch(()=>{});return;}
  const Audio=window.AudioContext||window.webkitAudioContext;
  if(!Audio)return;
  if(!ctx){ctx=new Audio();master=ctx.createGain();master.gain.value=.64;master.connect(ctx.destination);loadSamples();}
  ctx.resume().then(schedule).catch(()=>{});
  if(!timer)timer=setInterval(schedule,55);
}
export function playMusic(on,restart=false){playing=on;if(restart){stopVoices();step=0;next=0;}sync();}
export function finishMusic(won){
  clearInterval(timer);timer=null;
  stopVoices();
  if(ctx&&audible&&playing){
    const at=ctx.currentTime+.03;
    const melody=won?[72,76,79,84]:[69,65,62];
    melody.forEach((pitch,i)=>note(pitch,at+i*.105,.35,.105));
    sample(won?'result-clear':'result-miss',at+.32,1,true);
  }
  playing=false;
}
export function toggleAudio(){audible=!audible;sync();return audible;}
export function sound(event,chain=1,sara=false,bread=false,food=[],ending=false){
  if(!ctx||!audible||!playing)return;
  const t=ctx.currentTime+.012;
  if(event==='land'){note(57,t,.14,.17,'sine',-9);note(81,t,.065,.025);return;}
  if(event==='turn'){note(74,t,.105,.065,'sine',4);return;}
  if(event==='move'){note(65,t,.065,.043,'sine',-2);return;}
  const root=[72,74,76,79,81][Math.min(4,chain-1)];
  for(const color of food){
    const hit=t+(color===4?.41:.18);
    if(!sample(materials[color-1],hit,.80/Math.sqrt(food.length)))note(root,hit,.10,.08,'triangle',-6);
  }
  if(sara&&!sample('sara',t+.095,.88))note(65,t+.095,.32,.16,'sine',11);
  note(root+7,t+.065,.23,.09);
  stopVoices();
  const fromOven=event==='oven';
  const call=pick(fromOven?baking:reactions[Math.min(chain,reactions.length)-1]);
  const duration=ending?0:sample(call,t+.045,1,true);
  if(bread&&!fromOven&&!ending)sample(pick(baking),t+.17+duration,.94,true);
  if(sara)note(88,t+.48,.32,.046);
  if(bread){const when=t+(sara?.52:.32);note(76,when,.55,.115);note(88,when,.16,.032);note(84,when+.16,.69,.10);}
}
