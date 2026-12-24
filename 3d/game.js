// What happens in the game: events, steering, sounds, voices and voice orders. The 3D picture is in view.js.
import * as View from './view.js';
const VOICES=new URL('../voices/',import.meta.url).href;
const FX=View.fx,cv=document.getElementById('c');
let W=0,H=0;
function resize(){W=innerWidth;H=innerHeight;View.resize(W,H)}

const R=(a,b)=>a+Math.random()*(b-a);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=a=>{while(a>Math.PI)a-=2*Math.PI;while(a<-Math.PI)a+=2*Math.PI;return a};
const pick=a=>a[Math.floor(Math.random()*a.length)];

/* ---------- state ---------- */
let heading=0,drag=0,tiltA=0,tiltSm=0,base=null,dir=1,tiltOn=false,gotMotion=false;
let t=0,last=0,running=false,gold=0,shake=0,flash=0,storm=0,lava=0,rainbow=0,rainbowB=0,nextEvent=5,lastEv='',fireCD=0;
let hurricane=0,snow=0,snowDepth=0,spin=0,sleigh=null;
let parrotFlap=0,jellyAt=-9,fires=[],waterCD=0,fireNag=0;
let objs=[],balls=[];
const speed=14;

/* ---------- audio ---------- */
let ac=null,master,musicG,sfxG,musicOn=true;
function initAudio(){
  if(ac)return;
  const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
  ac=new AC();
  master=ac.createGain();master.gain.value=.9;master.connect(ac.destination);
  musicG=ac.createGain();musicG.gain.value=.55;musicG.connect(master);
  sfxG=ac.createGain();sfxG.gain.value=1;sfxG.connect(master);
  // ocean waves: looping noise with slow swell
  const nb=noiseBuf(4),src=ac.createBufferSource();src.buffer=nb;src.loop=true;
  const lp=ac.createBiquadFilter();lp.type='lowpass';lp.frequency.value=450;
  const g=ac.createGain();g.gain.value=.10;
  const lfo=ac.createOscillator(),lg=ac.createGain();lfo.frequency.value=.13;lg.gain.value=.07;lfo.connect(lg);lg.connect(g.gain);lfo.start();
  src.connect(lp);lp.connect(g);g.connect(master);src.start();
  setInterval(sched,40);
}
function noiseBuf(sec){const b=ac.createBuffer(1,ac.sampleRate*sec,ac.sampleRate),d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return b}
const mf=m=>440*Math.pow(2,(m-69)/12);
function tone(m,at,dur,type,vol,dest,detune){
  const o=ac.createOscillator(),g=ac.createGain();o.type=type;o.frequency.value=mf(m);if(detune)o.detune.value=detune;
  g.gain.setValueAtTime(0,at);g.gain.linearRampToValueAtTime(vol,at+.02);g.gain.setValueAtTime(vol*.8,at+dur*.6);g.gain.exponentialRampToValueAtTime(.001,at+dur);
  o.connect(g);g.connect(dest);o.start(at);o.stop(at+dur+.05);
}
// an original jig in D minor, 6/8 (each number = eighth notes)
const MEL=[[[74,2],[69,1],[74,2],[77,1]],[[76,2],[74,1],[72,3]],[[70,2],[69,1],[67,2],[69,1]],[[74,3],[69,3]],
           [[74,2],[69,1],[74,2],[77,1]],[[79,2],[77,1],[76,2],[74,1]],[[72,2],[76,1],[74,2],[73,1]],[[74,6]],
           [[77,2],[76,1],[77,2],[79,1]],[[81,3],[77,3]],[[76,2],[74,1],[76,2],[77,1]],[[76,3],[69,3]],
           [[77,2],[76,1],[77,2],[79,1]],[[81,2],[79,1],[77,2],[76,1]],[[74,2],[73,1],[74,2],[76,1]],[[74,6]]];
const BASS=[50,48,46,45,50,43,45,50,46,41,43,45,46,48,45,50];
let bar=0,barT=0;
function sched(){
  if(!ac||!running)return;
  const danger=objs.some(o=>o.danger&&!o.gone);
  const e8=danger?.13:.17;
  if(barT<ac.currentTime)barT=ac.currentTime+.05;
  while(barT<ac.currentTime+.25){
    const b=bar%16;let at=barT;
    for(const[n,l]of MEL[b]){tone(n,at,l*e8*.95,'square',.045,musicG);tone(n,at,l*e8*.95,'sawtooth',.025,musicG,8);at+=l*e8}
    const r=BASS[b];
    tone(r-12,barT,e8*2.6,'triangle',.22,musicG);tone(r-5,barT+e8*3,e8*2.6,'triangle',.16,musicG);
    thump(barT);thump(barT+e8*3);
    if(danger){tone(r+12,barT+e8,e8*.6,'square',.03,musicG);tone(r+12,barT+e8*4,e8*.6,'square',.03,musicG)}
    barT+=e8*6;bar++;
  }
}
function thump(at){const o=ac.createOscillator(),g=ac.createGain();o.frequency.setValueAtTime(120,at);o.frequency.exponentialRampToValueAtTime(45,at+.15);g.gain.setValueAtTime(.25,at);g.gain.exponentialRampToValueAtTime(.001,at+.2);o.connect(g);g.connect(musicG);o.start(at);o.stop(at+.25)}
function noise(dur,f,type,vol,q,delay){
  if(!ac)return;const at=ac.currentTime+(delay||0),s=ac.createBufferSource();s.buffer=noiseBuf(dur+.1);
  const fl=ac.createBiquadFilter();fl.type=type;fl.frequency.setValueAtTime(f,at);if(q)fl.Q.value=q;
  const g=ac.createGain();g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.001,at+dur);
  s.connect(fl);fl.connect(g);g.connect(sfxG);s.start(at);return fl;
}
function sweep(f0,f1,dur,type,vol,delay){
  if(!ac)return;const at=ac.currentTime+(delay||0),o=ac.createOscillator(),g=ac.createGain();o.type=type;
  o.frequency.setValueAtTime(f0,at);o.frequency.exponentialRampToValueAtTime(f1,at+dur);
  g.gain.setValueAtTime(vol,at);g.gain.exponentialRampToValueAtTime(.001,at+dur);o.connect(g);g.connect(sfxG);o.start(at);o.stop(at+dur+.05);
}
const S={
  boom(v=1){noise(1.2,900,'lowpass',.9*v);sweep(90,30,.6,'sine',.8*v)},
  splash(v=1){noise(.6,1400,'bandpass',.5*v,.7)},
  squeak(){for(let i=0;i<3;i++){sweep(1300,2600,.12,'sine',.18,i*.16);sweep(2600,1700,.08,'sine',.15,i*.16+.12)}},
  rumble(){const f=noise(4,140,'lowpass',.9);sweep(55,30,3,'sawtooth',.25)},
  thunder(){noise(3,350,'lowpass',.9,0,.15);noise(.3,3000,'highpass',.3)},
  chomp(){sweep(220,60,.25,'square',.35);noise(.3,800,'lowpass',.6);sweep(200,50,.25,'square',.3,.28);noise(.3,800,'lowpass',.6,0,.28)},
  fanfare(){if(!ac)return;const at=ac.currentTime;[74,78,81,86,81,86].forEach((n,i)=>tone(n,at+i*.11,i>4?.6:.16,'triangle',.25,sfxG))},
  coin(){if(!ac)return;const at=ac.currentTime;tone(88,at,.08,'square',.08,sfxG);tone(93,at+.08,.25,'square',.08,sfxG)},
  horn(){if(!ac)return;const at=ac.currentTime;[45,52,45.1].forEach(n=>tone(n,at,1.4,'sawtooth',.16,sfxG))},
  bell(){if(!ac)return;const at=ac.currentTime;for(const k of[0,.5]){tone(88,at+k,1.5,'sine',.22,sfxG);tone(95,at+k,1,'sine',.08,sfxG)}},
  wind(d=4){noise(d,450,'bandpass',.4,.5);noise(d*.8,950,'bandpass',.2,.8,.3)},
  jingle(){if(!ac)return;const at=ac.currentTime;for(let i=0;i<14;i++)tone(R(100,106),at+i*.12+R(0,.03),.08,'square',.035,sfxG)},
  blow(){noise(1.4,700,'bandpass',.45,.5)},
  magic(){if(!ac)return;const at=ac.currentTime;[81,84,88,91,96].forEach((n,i)=>tone(n,at+i*.09,.4,'sine',.12,sfxG))},
  squawk(){sweep(1900,900,.14,'sawtooth',.1);sweep(1700,1000,.2,'sawtooth',.09,.17)},
  boing(){sweep(180,620,.22,'sine',.28);sweep(620,240,.3,'sine',.2,.2)},
  hiss(){noise(.8,3200,'highpass',.3);noise(.5,900,'bandpass',.2,.8)},
  crackle(){noise(.05,2600,'bandpass',.22,2)},
  splat(){noise(.5,500,'lowpass',.8);sweep(320,70,.35,'sine',.35)}
};

/* ---------- speech + banner ---------- */
const banner=document.getElementById('banner');let bannerT=0,voice=null,parrotVoice=null,ranked=[],basePitch=.85,talking=false,quietAt=0,gen=0,pending=0;
const SYN='speechSynthesis'in window;
// rank the voices this device has: downloaded natural voices first, British-sounding men for the captain, never the joke voices
const NOVELTY=/Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Hysterical|Deranged/i;
const ROBOT=/Eddy|Flo\b|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Fred|Junior|Ralph|Kathy|Princess|Vicki|Victoria|Agnes|Bruce/i;
const GIRL=/Samantha|Karen|Moira|Tessa|Serena|Kate|Fiona|Female|Zira|Susan|Martha|Catherine|Libby|Sonia|Allison|Ava|Zoe|Nicky|Aria|Jenny/i;
function voiceScore(v){const n=v.name+' '+v.voiceURI;if(NOVELTY.test(v.name))return -999;let sc=0;
  if(ROBOT.test(v.name))sc-=60;
  if(/premium/i.test(n))sc+=45;else if(/enhanced/i.test(n))sc+=35;
  if(/siri/i.test(n))sc+=30;if(/natural|neural|online/i.test(n))sc+=35;if(/google/i.test(n))sc+=15;
  if(/en[-_](GB|IE|AU|NZ)/i.test(v.lang))sc+=8;else if(/en[-_]US/i.test(v.lang))sc+=3;
  if(/Daniel|Arthur|Oliver|Malcolm|Gordon|\bLee\b|Aaron|\bTom\b|Evan|Nathan|\bAlex\b|Jamie|Rishi|Ryan|\bGuy\b|Thomas|George|\bMale/i.test(v.name))sc+=12;
  return sc}
let savedVoice='';try{savedVoice=localStorage.getItem('pw-voice')||''}catch(e){}
function pickVoice(){
  const seen={};ranked=speechSynthesis.getVoices().filter(v=>/^en/i.test(v.lang)&&voiceScore(v)>-100&&!seen[v.name]&&(seen[v.name]=1)).sort((a,b)=>voiceScore(b)-voiceScore(a));
  voice=ranked.find(v=>v.name===savedVoice)||ranked[0]||null;
  parrotVoice=ranked.find(v=>v!==voice&&GIRL.test(v.name)&&voiceScore(v)>-50)||voice;
  basePitch=voice&&voiceScore(voice)>=30?.92:.8;
}
if(SYN){pickVoice();speechSynthesis.onvoiceschanged=pickVoice}
// the music drops down while someone is talking so the words are easy to hear
function duck(on){if(musicG&&musicOn&&ac)musicG.gain.setTargetAtTime(on?.2:.55,ac.currentTime,.12)}
// speak a line one sentence at a time: excited sentences a little faster and higher, the parrot high and squawky
/* recorded voice clips (made by tools/make_voices.py); the device's own speech fills any gaps */
let clips=null,clipBuf={},clipSrc=null,voiceG=null,voiceQ=Promise.resolve(),useClips=savedVoice===''||savedVoice==='recorded';
fetch(VOICES+'index.json').then(r=>r.ok?r.json():null).then(j=>{if(j&&j.keys)clips=new Set(j.keys)}).catch(()=>{});
function clipKey(parrot,b){let h=0x811c9dc5;for(const ch of (parrot?'p:':'c:')+b){h^=ch.codePointAt(0);h=Math.imul(h,0x01000193)>>>0}return h.toString(16).padStart(8,'0')}
function getBuf(k){return clipBuf[k]||(clipBuf[k]=fetch(VOICES+''+k+'.mp3').then(r=>{if(!r.ok)throw 0;return r.arrayBuffer()}).then(a=>new Promise((res,rej)=>ac.decodeAudioData(a,res,rej))).catch(e=>{delete clipBuf[k];throw e}))}
function preloadClips(){if(!clips||!ac)return;const ks=[...clips];let i=0;const nxt=()=>{if(i>=ks.length)return;getBuf(ks[i++]).catch(()=>{}).finally(()=>setTimeout(nxt,40))};nxt();nxt()}
function hush(){gen++;pending=0;voiceQ=Promise.resolve();try{if(SYN)speechSynthesis.cancel()}catch(e){}try{clipSrc&&clipSrc.stop()}catch(e){}clipSrc=null}
async function playClips(plan,g){
  if(g!==gen)return;pending++;talking=true;duck(1);
  try{for(const[k,rate]of plan){const buf=await getBuf(k);if(g!==gen)return;
    await new Promise(res=>{const src=ac.createBufferSource();src.buffer=buf;src.playbackRate.value=rate;src.connect(voiceG);src.onended=res;clipSrc=src;src.start()});
    if(g!==gen)return;await new Promise(z=>setTimeout(z,110))}}
  catch(e){if(g===gen&&SYN)speakTTS(plan.map(x=>x[2]),plan[0]&&plan[0][1]>1)}
  finally{if(g===gen&&--pending<=0){pending=0;talking=false;quietAt=performance.now();duck(0)}}
}
// speak a line one sentence at a time; the parrot uses its own clips, or the captain's played high and fast
function speak(txt,parrot){
  const bits=(txt.replace(/[^\p{L}\p{N}\s!?,.']/gu,'').match(/[^!?.]+[!?.]*/g)||[]).map(b=>b.trim()).filter(Boolean);
  if(useClips&&clips&&ac){
    if(!voiceG){voiceG=ac.createGain();voiceG.gain.value=1.15;voiceG.connect(ac.destination)}
    const plan=bits.map(b=>{const kp=clipKey(1,b),kc=clipKey(0,b);if(parrot&&clips.has(kp))return[kp,1,b];if(clips.has(kc))return[kc,parrot?1.4:1,b];return null});
    if(plan.length&&plan.every(Boolean)){const g=gen;voiceQ=voiceQ.then(()=>playClips(plan,g));return}
  }
  if(SYN)speakTTS(bits,parrot);
}
function speakTTS(bits,parrot){
  const g=gen;
  for(const b of bits){const u=new SpeechSynthesisUtterance(b),ex=/!$/.test(b),q=/\?$/.test(b);
    if(parrot){u.voice=parrotVoice;u.pitch=1.9;u.rate=1.12}
    else{u.voice=voice;u.pitch=basePitch+(ex?.08:q?.12:0);u.rate=ex?1:.92}
    u.volume=1;pending++;talking=true;
    u.onstart=()=>{if(g===gen)duck(1)};
    u.onend=u.onerror=()=>{if(g!==gen)return;if(--pending<=0){pending=0;talking=false;quietAt=performance.now();duck(0)}};
    speechSynthesis.speak(u)}
}
function say(txt,show){
  banner.textContent=show||txt;banner.classList.add('show');clearTimeout(bannerT);bannerT=setTimeout(()=>banner.classList.remove('show'),3800);
  if(!SYN&&!clips)return;
  if(!/^\s*squawk/i.test(txt))lastLine=(txt.match(/[^!?.]+[!?.]?/)||[''])[0].trim();
  try{hush();speak(txt,/^\s*squawk/i.test(txt))}catch(e){}
}
// the parrot chimes in after the captain
const ECHO={dolphins:'Squawk! Dolphins!',shark:'Shark! Shark! Squawk!',volcano:'Hot hot hot! Squawk!',treasure:'Pieces of eight!',storm:'Batten down the hatches!',
  kraken:'Kraken! Kraken!',whale:'Thar she blows!',pirates:'Scallywags! Squawk!',rainbow:'Pretty! Pretty!',mermaid:'Hello, mermaid!',turtles:'Slow and steady! Squawk!',
  squid:'Squishy squid!',jellyfish:'Wibble wobble!',bottle:'Polly wants the bottle!',iceberg:'Brrr! Cold toes!',flyingfish:'Fish can fly! Squawk!',hurricane:'Hold on to your feathers!',tornado:'Twister! Twister! Squawk!',blizzard:'Brrr! Brrr! Squawk!',
  santa:'Ho ho ho! Squawk!',presents:'Presents for me?',ghosts:'Boo! Squawk!',pumpkins:'Pumpkins! Squawk!',bunny:'Hop hop hop!',eggs:'Eggs! Eggs! Squawk!',fireworks:'Ooh! Aah! Squawk!',shipfire:'Fire! Fire! Squawk!'};
function parrotEcho(n){if(!SYN||!ECHO[n])return;if(n!=='shipfire'&&Math.random()<.35)return;parrotSay(ECHO[n])}

/* ---------- helpers ---------- */
function addGold(n){gold+=n;document.getElementById('gold').textContent='🪙 '+gold;S.coin()}
function near(o,w){return o.d<7&&o.d>-3&&Math.abs(wrap(o.b-heading))<w}
const ahead=s=>heading+R(-s,s);
const inkEl=document.getElementById('ink');
function inkSplats(){
  for(let i=0;i<4;i++){const s=R(16,24),d=document.createElement('div');d.className='splat';d.style.cssText=`left:${12+i*22+R(-4,4)}%;top:${R(8,48)}%;width:${s}vmin;height:${s}vmin;transform:rotate(${R(0,360)}deg)`;
    let c='<circle cx="50" cy="50" r="26"/>';for(let k=0;k<12;k++){const a=k/12*6.28+R(-.2,.2),l=R(24,42);c+=`<circle cx="${50+Math.cos(a)*l}" cy="${50+Math.sin(a)*l}" r="${R(3,9)}"/>`}
    d.innerHTML='<svg viewBox="0 0 100 100">'+c+'<circle cx="41" cy="40" r="5" fill="#fff" opacity=".3"/></svg>';inkEl.appendChild(d);setTimeout(()=>d.remove(),4200)}
}
const bubbleEl=document.getElementById('bubble');let bubbleT=0;
function showBubble(txt){const p=View.parrotAt();bubbleEl.textContent=txt;bubbleEl.style.right=Math.max(12,W-p.x+p.r*.15)+'px';bubbleEl.style.bottom=(H-p.top+8)+'px';bubbleEl.classList.add('show');clearTimeout(bubbleT);bubbleT=setTimeout(()=>bubbleEl.classList.remove('show'),2800)}

/* ---------- events ---------- */
const EV={
  dolphins(){
    const b=ahead(.5),side=Math.random()<.5?-1:1;
    for(let i=0;i<4;i++)objs.push({e:'🐬',b:b+i*.12*side,d:75+i*7,size:1,vb:-side*.05,ph:i*1.3,kind:'dolphin',flip:side>0,
      hitW:.3,onHit(o){S.squeak();say('The dolphins say hello!');addGold(1)}});
    S.squeak();say('Dolphins! Look, they are jumping!','🐬 Dolphins! 🐬');
  },
  shark(){
    objs.push({e:'🦈',b:ahead(.45),d:95,size:1.3,kind:'shark',danger:1,home:.16,vd:4,shoot:1,hp:1,hitW:.22,flip:Math.random()<.5,
      onShot(o){o.gone=1;FX.splash(o,30,'#cfefff');S.splash(1.2);addGold(3);say('Good shot! The shark swam away!','🦈 Bye bye shark!')},
      onHit(o){shake=1;S.chomp();say('Chomp! The shark bit our ship! Arrr!','🦈 CHOMP! 🦈')}});
    document.getElementById('fire').classList.add('glow');
    say('Shark attack! Turn the wheel! Fire the cannon!','🦈 SHARK ATTACK! 🦈');
  },
  volcano(){
    const o={e:'🌋',b:ahead(.35),d:98,size:4,vd:-12.5,kind:'volcano',hitW:0,erupt:0,life:22};
    objs.push(o);say('Land ho! A volcano island!','🌋 Volcano Island');
    setTimeout(()=>{if(o.gone)return;o.erupt=11;lava=1;shake=.6;S.rumble();say('Volcano eruption! Look out for the lava!','🌋 ERUPTION! 🔥');
      for(let i=0;i<9;i++)setTimeout(()=>objs.push({kind:'rock',e:'🔥',b:heading+R(-.6,.6),d:R(15,55),z:1,size:.8,vd:-speed}),400+i*700)},3500);
  },
  treasure(){
    objs.push({e:'🏝️',b:ahead(.6),d:96,size:2,kind:'island',hitW:.38,
      onHit(o){o.gone=1;S.fanfare();addGold(10);FX.coins(26);say('Treasure! You found the gold! Hooray!','💰 TREASURE! 💰')}});
    say('Treasure island ahead! Steer the ship to the island!','🏝️ Treasure Island! 🏝️');
  },
  storm(){storm=15;flash=1;S.thunder();say('A storm is coming! Hold the wheel tight, Captain!','⛈️ STORM! ⛈️')},
  kraken(){
    objs.push({e:'🐙',b:ahead(.35),d:90,size:1.6,maxSz:.22,kind:'kraken',danger:1,vd:-4,shoot:1,hp:3,hitW:.35,
      onShot(o){o.hp--;S.splash();FX.splash(o,16,'#c9a5ff');if(o.hp<=0){o.sink=1;addGold(5);say('You beat the Kraken! Hooray!','🐙 Kraken defeated!')}else say(pick(['Again! Fire again!','He does not like that!','One more shot!']))},
      onHit(o){shake=1;S.rumble();say('The Kraken is tickling our ship! Ha ha!','🐙 Tickle tickle!')}});
    document.getElementById('fire').classList.add('glow');
    say('It is the Kraken! Fire the cannon!','🐙 THE KRAKEN! 🐙');
  },
  whale(){
    objs.push({e:'🐳',b:ahead(.5),d:80,size:2.2,kind:'whale',vb:.04,spout:0,hitW:.3,flip:true,
      onHit(o){S.blow();say('Whoa! The whale gave us a shower!');}});
    say('There she blows! A giant whale!','🐳 A whale! 🐳');
  },
  pirates(){
    const s=Math.random()<.5?-1:1;
    objs.push({e:'⛵',b:heading+.55*s,d:60,size:1.8,kind:'pirates',danger:1,vb:-.09*s,vd:-6,shoot:1,hp:2,fire:2,hitW:.3,flag:1,
      onShot(o){o.hp--;S.boom(.5);FX.splash(o,20,'#8a5a2b');if(o.hp<=0){o.sink=1;addGold(8);FX.coins(14);say('Hooray! We beat the bad pirates!','🏴‍☠️ Victory! 🏴‍☠️')}},
      onHit(o){shake=.5;S.boom(.6)}});
    document.getElementById('fire').classList.add('glow');
    say('Enemy pirates! Fire the cannon!','🏴‍☠️ ENEMY PIRATES! 🏴‍☠️');
  },
  rainbow(){rainbow=16;rainbowB=heading+R(-.3,.3);S.magic();say('Look up! A beautiful rainbow!','🌈 Rainbow! 🌈')},
  mermaid(){
    objs.push({e:'🧜‍♀️',b:ahead(.5),d:70,size:1.3,kind:'mermaid',hitW:.25,ph:0,
      onHit(o){S.magic();addGold(2);say('The mermaid gave you a shiny coin!')}});
    S.magic();say('A mermaid! Wave hello!','🧜‍♀️ A mermaid! 🧜‍♀️');
  },
  turtles(){
    const b=ahead(.5),side=Math.random()<.5?-1:1;
    [[1.25,0,0],[.75,.11,4],[.65,-.12,7]].forEach(([sz,db,dd],i)=>objs.push({b:b+db,d:72+dd,size:sz,vb:side*.035,ph:i*2.1,kind:'turtle',hitW:.28,
      onHit(o){if(i)return;S.magic();addGold(2);say('The sea turtles say hello! Slow and steady!')}}));
    S.magic();say('Sea turtles! A mommy turtle and her babies!','🐢 Sea turtles! 🐢');
  },
  squid(){
    objs.push({b:ahead(.3),d:88,size:2.4,maxSz:.3,kind:'squid',danger:1,vd:-3,shoot:1,hp:3,hitW:.35,
      onShot(o){o.hp--;S.splash();FX.splash(o,18,'#3a1f4a');if(o.hp<=0){o.sink=1;addGold(6);FX.coins(10);say('The giant squid swam away! Hooray!','🦑 Squid scared away!')}else say(pick(['Splash! Again!','Squishy! Fire again!','He is wiggling! One more!']))},
      onHit(o){shake=.8;S.splat();inkSplats();say('Splat! The giant squid squirted ink! Ha ha!','🦑 SPLAT! 🦑')}});
    document.getElementById('fire').classList.add('glow');
    say('A giant squid! Fire the cannon!','🦑 GIANT SQUID! 🦑');
  },
  jellyfish(){
    const b=ahead(.45);
    for(let i=0;i<8;i++)objs.push({b:b+R(-.28,.28),d:58+i*5+R(0,4),size:R(.55,.95),kind:'jelly',ph:R(0,6),hue:pick([300,320,190,265,35]),hitW:.08,
      onHit(o){S.boing();if(t-jellyAt>3){jellyAt=t;say(pick(['Boing! Bouncy jellyfish!','Wiggly wobbly jellyfish!']))}}});
    S.magic();say('Glowing jellyfish! So wiggly!','✨ Jellyfish! ✨');
  },
  bottle(){
    objs.push({b:ahead(.5),d:70,size:.9,kind:'bottle',hitW:.3,
      onHit(o){o.gone=1;S.magic();addGold(5);FX.coins(8);say(pick(['A message in a bottle! It says: you are the best captain ever!','A message in a bottle! It says: keep sailing, treasure is near!']),'📜 A message! 📜')}});
    say('A bottle is floating in the sea! Steer to catch it!','🍾 Message in a bottle!');
  },
  iceberg(){
    objs.push({b:ahead(.6),d:96,size:3.4,kind:'iceberg',vd:-10,hitW:0,life:24});
    S.squeak();say('Brrr! A chilly iceberg with penguins!','🐧 Iceberg! 🐧');
  },
  flyingfish(){
    const b=ahead(.4),side=Math.random()<.5?-1:1;
    for(let i=0;i<7;i++)objs.push({b:b-side*R(0,.3),d:30+R(0,28),size:R(.5,.7),kind:'ffish',vb:side*.22,ph:R(0,1.4),flip:side<0,life:9});
    S.squeak();say('Flying fish! Look how far they fly!','🐟 Flying fish! 🐟');
  },
  shipfire(){
    if(fires.length)return;
    const n=Math.random()<.5?2:3,ks=[0,1,2].sort(()=>Math.random()-.5).slice(0,n);
    fires=ks.map(k=>({k,hp:3,born:t,ph:R(0,6),cd:0}));fireNag=t+9;
    shake=.5;S.boom(.4);S.bell();parrotFlap=2;
    say('Oh no! Fire on the ship! Tap the fire, or press the water button to splash it!','🔥 FIRE ON THE SHIP! 🔥');
  },
  hurricane(){if(hurricane>0||snow>0)return;hurricane=16;storm=16;flash=1;S.thunder();S.wind(6);shake=.6;parrotFlap=2;
    say('Hurricane! Hold on tight, Captain! Keep turning the wheel!','🌀 HURRICANE! 🌀')},
  tornado(){
    objs.push({kind:'tornado',b:ahead(.35),d:85,vd:-3,size:2,home:.06,danger:1,hitW:.16,wob:R(0,6),
      onHit(o){o.gone=1;spin=2.4;shake=1;S.wind(3);S.squeak();addGold(2);say('Wheee! The tornado spun our ship around and around!','🌪️ Wheee! 🌪️')}});
    S.wind(4);say('A tornado! Steer away from the twister!','🌪️ TORNADO! 🌪️')},
  blizzard(){if(snow>0||hurricane>0)return;snow=18;S.wind(4);parrotFlap=2;say('A blizzard! Look at all the snow! Brrr!','❄️ BLIZZARD! ❄️')},
  santa(){if(sleigh)return;sleigh={t0:t,b0:heading,dir:Math.random()<.5?1:-1,drop:t+2.2};S.jingle();say('Ho ho ho! It is Santa and his reindeer! Catch the presents!','🎅 Santa! 🎅')},
  presents(){const b=ahead(.4);for(let i=0;i<4;i++)objs.push(presentObj(b+R(-.3,.3),60+i*8,0));S.jingle();say('Presents floating in the sea! Steer to catch them!','🎁 Presents! 🎁')},
  ghosts(){
    objs.push({kind:'ghostship',b:ahead(.4),d:72,size:1.8,vd:-5,vb:.03,danger:1,shoot:1,hp:3,hitW:.3,
      onShot(o){o.hp--;S.magic();FX.splash(o,20,'#c8ffe8');if(o.hp<=0){o.sink=1;addGold(6);FX.coins(10);say('The ghosts giggled and floated away! Hee hee!','👻 Bye bye ghosts!')}else say(pick(['Boo! Hee hee!','The ghost says: you found me!','Ha ha! Boo to you too!']))},
      onHit(o){shake=.4;S.magic();say('Boo! The ghosts said boo! Then they laughed! Ha ha!','👻 BOO! 👻')}});
    document.getElementById('fire').classList.add('glow');say('A ghost ship! The friendly ghosts want to play! Fire the cannon to say boo!','👻 GHOST SHIP! 👻')},
  pumpkins(){const b=ahead(.4);for(let i=0;i<4;i++)objs.push({kind:'pumpkin',b:b+R(-.3,.3),d:60+i*8,size:.9,hitW:.18,ph:R(0,6),
      onHit(o){o.gone=1;S.coin();addGold(2);FX.coins(4);say(pick(['A jack o lantern!','A glowing pumpkin!','Pumpkin treasure!']))}});
    say('Glowing pumpkins! Steer to catch them!','🎃 Pumpkins! 🎃')},
  bunny(){objs.push({kind:'bunnyisle',b:ahead(.5),d:96,size:2,hitW:.38,
      onHit(o){o.gone=1;S.fanfare();addGold(8);FX.toss(['egg0','egg1','egg2','egg3','egg4','chick'],12);
        say('The Easter bunny gave you eggs and treats! Hooray!','🐰 Happy Easter! 🐰')}});
    say('The Easter bunny is on that island! Steer there!','🐰 Easter Bunny Island!')},
  eggs(){const b=ahead(.4),cols=[['#ffb3c8','#e84f8a'],['#b3e5ff','#2a7fd4'],['#fff3a3','#e0a100'],['#c8f7c5','#2e9a46'],['#e0c3ff','#7e3fc4']];
    for(let i=0;i<5;i++){const c=pick(cols);objs.push({kind:'egg',b:b+R(-.3,.3),d:58+i*7,size:.9,hitW:.18,ph:R(0,6),c:c[0],c2:c[1],
      onHit(o){o.gone=1;S.magic();addGold(2);FX.toss(['chick'],1,.5);say(pick(['An Easter egg! A chick hatched! Peep peep!','A pretty egg!','Peep peep! Hello, little chick!']))}})}
    say('Easter eggs floating in the sea! Catch them!','🥚 Easter eggs! 🥚')},
  fireworks(){const cols=HOLI==='july4'?['#ff3b30','#ffffff','#0a84ff']:['#ff3b30','#ffcc00','#34c759','#0a84ff','#ff2d95','#ffffff'];
    for(let i=0;i<11;i++)setTimeout(()=>{if(!running)return;sweep(400,1400,1.1,'sine',.05);FX.rocket(cols,()=>{S.boom(.25);setTimeout(()=>S.crackle(),300);setTimeout(()=>S.crackle(),450)})},i*650);
    say(HOLI==='july4'?'Fireworks! Happy Fourth of July!':'Fireworks! Happy New Year!','🎆 Fireworks! 🎆')}
};
function presentObj(b,d,z){return{kind:'present',b,d,z,size:.9,hitW:.2,c:pick(['#e53935','#1e88e5','#43a047','#8e24aa']),ph:R(0,6),
  onHit(o){o.gone=1;S.fanfare();addGold(3);FX.coins(5);FX.toss(['present'],1,.3);say(pick(['A present from Santa! Hooray!','Ho ho ho! A present!','You caught a present!']))}}}
function nextEv(){
  const busy=objs.some(o=>o.danger&&!o.gone)||storm>0||hurricane>0||fires.length>0;
  if(busy){nextEvent=t+3;return}
  let names=Object.keys(EV).filter(n=>n!==lastEv&&!HOLIDAY_EVENTS.includes(n));let n=pick(names);
  if(HOLI&&HEV[HOLI]&&Math.random()<.35){const hn=HEV[HOLI].filter(x=>x!==lastEv);if(hn.length)n=pick(hn)}
  if(HOLI==='christmas'&&n!=='blizzard'&&Math.random()<.08)n='blizzard';
  lastEv=n;EV[n]();parrotFlap=1.4;parrotEcho(n);
  nextEvent=t+R(10,15);
}

/* ---------- cannon ---------- */
function fire(){
  if(fires.length){spray();return}
  if(!running||fireCD>0)return;fireCD=.6;S.boom();shake=Math.max(shake,.35);
  balls.push({b:heading,d:4});FX.cannon();
}

/* ---------- fire on the ship ---------- */
function spray(){
  if(!running||!fires.length||waterCD>0)return;waterCD=.35;
  const f=fires.reduce((a,b)=>b.hp<a.hp?b:a);S.splash(.6);S.hiss();FX.spray(f.k);setTimeout(()=>hitFire(f),430);
}
function pour(f){if(f.cd>t)return;f.cd=t+.25;S.splash(.7);FX.spray(f.k,true);setTimeout(()=>hitFire(f),260)}
function hitFire(f){
  if(!fires.includes(f))return;f.hp--;S.hiss();FX.steam(f.k,f.hp<=0);
  if(f.hp>0)return;
  fires=fires.filter(g=>g!==f);addGold(1);
  if(fires.length)say(pick(['Splash! That one is out!','Sizzle! Good job! Now the next one!','Psssh! Keep going, Captain!']));
  else{addGold(5);FX.coins(16);S.fanfare();parrotFlap=2;say('Hooray! You put out the fire, Captain! The ship is safe!','🚒 Fire is out! 🎉');nextEvent=Math.max(nextEvent,t+6)}
}
function fireTick(dt){
  waterCD-=dt;const fb=document.getElementById('fire'),want=fires.length?'SPLASH!':'BOOM!';
  if(fb.textContent!==want){fb.textContent=want;fb.classList.toggle('water',fires.length>0)}
  if(!fires.length)return;
  fb.classList.add('glow');if(Math.random()<dt*6)S.crackle();
  if(t>fireNag){fireNag=t+9;parrotFlap=1.4;S.squawk();say(pick(['Squawk! Fire! Splash it with water!','Quick, Captain! Tap the fire!','Press the blue button to splash the fire!']))}
}

/* ---------- buttons, tapping and steering ---------- */
const btnFx=(el,fn)=>el.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();el.classList.add('hit');setTimeout(()=>el.classList.remove('hit'),120);fn()});
btnFx(document.getElementById('fire'),fire);
btnFx(document.getElementById('horn'),()=>{S.horn();setTimeout(S.squawk,500);parrotFlap=1.6;say(pick(['Squawk! Pieces of eight!','Arrr! Ahoy, me hearties!','Yo ho ho!','Arrr! Full speed ahead!','Shiver me timbers!','Ahoy, Captain!','Hoist the sails!']))});
btnFx(document.getElementById('mus'),()=>{musicOn=!musicOn;if(musicG){musicG.gain.cancelScheduledValues(0);musicG.gain.value=musicOn?.55:0}document.getElementById('mus').style.opacity=musicOn?1:.45});
btnFx(document.getElementById('ctr'),()=>{base=null;drag=0;S.bell();say('Wheel straight ahead!')});
btnFx(document.getElementById('flip'),()=>{dir=-dir;say('Steering swapped!')});

let tapAt=-9;
const TAPS={dolphin:['squeak','Eee eee! Hello, dolphin!'],shark:['chomp','Chomp chomp! Silly shark!'],whale:['blow','Hello, big whale!'],turtle:['magic','Hello, sea turtle!'],
  jelly:['boing','Boing! Wiggly jellyfish!'],kraken:['rumble','Blub blub, said the Kraken!'],squid:['splat','Squishy squid!'],mermaid:['magic','The mermaid waves hello!'],
  iceberg:['squeak','The penguins say hello!'],volcano:['rumble','A volcano! Hot hot hot!'],island:['bell','Treasure island! Steer there!'],bunnyisle:['magic','The Easter bunny! Hop hop!'],
  pirates:['boom','Arrr! Silly pirates!'],ghostship:['magic','Boo! Hee hee!'],tornado:['thunder','A tornado! Steer away!'],ffish:['squeak','Flying fish!']};
function tapCreature(o){
  o.hop=1;
  if(['present','egg','pumpkin','bottle'].includes(o.kind)&&o.onHit&&!o.hit&&!(o.z>0)){o.hit=1;o.onHit(o);return}
  const rr=TAPS[o.kind];if(!rr)return;if(S[rr[0]])S[rr[0]]();if(performance.now()-tapAt>1500){tapAt=performance.now();say(rr[1])}
}
let dragging=false,lastAng=0;
cv.addEventListener('pointerdown',e=>{
  if(!running)return;const x=e.clientX,y=e.clientY,at=(p,k=1)=>Math.hypot(x-p.x,y-p.y)<p.r*k;
  for(const f of fires)if(at(View.flameAt(f))){pour(f);return}
  if(at(View.parrotAt())){parrotTalk();return}
  const g=View.wheelGeom();if(Math.hypot(x-g.x,y-g.y)<g.r*1.75){dragging=true;lastAng=Math.atan2(y-g.y,x-g.x);try{cv.setPointerCapture(e.pointerId)}catch(_){}return}
  let best=null;for(const o of objs){if(o.px==null||o.gone||o.sink)continue;if(Math.hypot(o.px-x,o.py-y)<Math.max(44,o.psz||0)&&(!best||o.d<best.d))best=o}
  if(best)tapCreature(best);
});
cv.addEventListener('pointermove',e=>{if(!dragging)return;const g=View.wheelGeom(),a=Math.atan2(e.clientY-g.y,e.clientX-g.x);drag=clamp(drag+wrap(a-lastAng),-Math.PI*2.5,Math.PI*2.5);lastAng=a});
const up=()=>dragging=false;cv.addEventListener('pointerup',up);cv.addEventListener('pointercancel',up);

/* ---------- voice commands ---------- */
const CMDS=[
  [/^(fire|fired|fires|fight|boom|shoot|cannon|canon|bang|pow)$/,()=>fire(),'💥 FIRE!'],
  [/^(left|lift|lef)$/,()=>{drag=clamp(drag-1.4,-Math.PI*2.5,Math.PI*2.5)},'⬅️ Left!'],
  [/^(right|write|rite|ride)$/,()=>{drag=clamp(drag+1.4,-Math.PI*2.5,Math.PI*2.5)},'➡️ Right!'],
  [/^(straight|strait|forward|ahead)$/,()=>{drag=0;base=null},'⬆️ Straight!'],
  [/^(arr+|ar|argh|ahoy|aye|yo|ho|pirate|pirates?ship)$/,()=>{S.horn();S.squawk();parrotFlap=1.4;say(pick(['Arrr!','Yo ho ho!','Ahoy!','Aye aye, Captain!']))},'🏴‍☠️ Arrr!'],
  [/^(dolphins?)$/,()=>summon('dolphins'),'🐬'],
  [/^(sharks?)$/,()=>summon('shark'),'🦈'],
  [/^(volcanos?|volcanoes|lava)$/,()=>summon('volcano'),'🌋'],
  [/^(storms?|thunder|lightning|rain)$/,()=>summon('storm'),'⛈️'],
  [/^(kraken|cracken|octopus)$/,()=>summon('kraken'),'🐙'],
  [/^(whales?)$/,()=>summon('whale'),'🐳'],
  [/^(treasure|gold|island)$/,()=>summon('treasure'),'💰'],
  [/^(pirates|enemy|enemies)$/,()=>summon('pirates'),'🏴‍☠️'],
  [/^(rainbows?)$/,()=>summon('rainbow'),'🌈'],
  [/^(mermaids?)$/,()=>summon('mermaid'),'🧜‍♀️'],
  [/^(turtles?|tortoises?)$/,()=>summon('turtles'),'🐢'],
  [/^(squid|squids|squit)$/,()=>summon('squid'),'🦑'],
  [/^(jelly|jellies|jellyfish|jellyfishes)$/,()=>summon('jellyfish'),'✨'],
  [/^(bottle|message)$/,()=>summon('bottle'),'🍾'],
  [/^(iceberg|ice|penguins?)$/,()=>summon('iceberg'),'🐧'],
  [/^(fish|fishes|flying)$/,()=>summon('flyingfish'),'🐟'],
  [/^(water|splash|squirt|spray|hose|wash|out)$/,()=>spray(),'💧 Splash!'],
  [/^(flames?|burning|smoke)$/,()=>summon('shipfire'),'🔥'],
  [/^(hurricane|hurricanes|wind|windy)$/,()=>summon('hurricane'),'🌀'],
  [/^(tornado|tornados|tornadoes|twister|twisters)$/,()=>summon('tornado'),'🌪️'],
  [/^(blizzard|blizzards|snow|snowing|snowy|snowstorm)$/,()=>summon('blizzard'),'❄️'],
  [/^(santa|santas|christmas|sleigh|reindeer|rudolph)$/,()=>summon('santa'),'🎅'],
  [/^(presents?|gifts?)$/,()=>summon('presents'),'🎁'],
  [/^(ghosts?|halloween|boo|spooky)$/,()=>summon('ghosts'),'👻'],
  [/^(pumpkins?)$/,()=>summon('pumpkins'),'🎃'],
  [/^(bunny|bunnies|rabbit|easter)$/,()=>summon('bunny'),'🐰'],
  [/^(eggs?)$/,()=>summon('eggs'),'🥚'],
  [/^(fireworks?)$/,()=>summon('fireworks'),'🎆'],
  [/^(parrot|polly|birdie|bird)$/,()=>parrotTalk(),'🦜'],
];
let summonAt=-99;
function summon(n){if(!running||t-summonAt<4)return;summonAt=t;lastEv=n;EV[n]();parrotFlap=1.4;parrotEcho(n);nextEvent=t+R(10,15)}
const heard=document.getElementById('heard');let heardT=0;
function hearWords(words){
  // ignore what the game's own voice is saying through the speaker
  if(!running||talking||performance.now()-quietAt<700)return;
  for(let w of words){w=w.toLowerCase().replace(/[^a-z]/g,'');if(!w)continue;
    for(const[re,fn,label]of CMDS)if(re.test(w)){fn();heard.textContent='🎤 '+label;heard.classList.add('show');clearTimeout(heardT);heardT=setTimeout(()=>heard.classList.remove('show'),1500);break}}
}
const micBtn=document.getElementById('mic');
let micOn=false,rec=null,dict=null,doneWords={};
const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
let dictP=null;
try{if(window.claude&&claude.use)dictP=claude.use('dictation').then(d=>dict=d).catch(()=>null)}catch(e){}
setTimeout(()=>{try{if(!dictP&&window.claude&&claude.use)dictP=claude.use('dictation').then(d=>dict=d).catch(()=>null)}catch(e){}},1500);
function micUI(on){micOn=on;micBtn.classList.toggle('on',on)}
function micFail(msg){micUI(false);say(msg)}
function startNative(){
  rec=new SR();rec.lang='en-US';rec.continuous=true;rec.interimResults=true;doneWords={};
  rec.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++){const ws=e.results[i][0].transcript.trim().split(/\s+/),n=doneWords[i]||0;if(ws.length>n){hearWords(ws.slice(n));doneWords[i]=ws.length}}};
  rec.onerror=e=>{if(e.error==='not-allowed'||e.error==='service-not-allowed'){rec=null;if(dict)startDict();else micFail('Voice orders need the microphone. Ask a grown-up to allow it.')}};
  rec.onend=()=>{if(micOn&&rec){doneWords={};try{rec.start()}catch(e){micUI(false)}}};
  rec.start();micUI(true);
}
let partN=0;
function startDict(){
  if(!dict.__wired){dict.__wired=1;
    dict.onPartial(({text})=>{const ws=String(text||'').trim().split(/\s+/);if(ws.length>partN){hearWords(ws.slice(partN));partN=ws.length}});
    dict.onFinal(({text})=>{const ws=String(text||'').trim().split(/\s+/);if(ws.length>partN)hearWords(ws.slice(partN));partN=0});
    dict.onState(({state})=>micUI(state==='listening'))}
  partN=0;dict.start().catch(()=>micFail('Voice orders need the microphone. Ask a grown-up to allow it.'));micUI(true);
}
function toggleMic(){
  if(micOn){micUI(false);if(rec){const r0=rec;rec=null;try{r0.stop()}catch(e){}}if(dict)dict.stop().catch(()=>{});return}
  if(dict){startDict();sayMic();return}
  if(SR){try{startNative();sayMic();return}catch(e){rec=null}}
  say('Voice orders do not work in this browser. Try Safari on the iPad.');
}
function sayMic(){say('I am listening, Captain! Shout fire!','🎤 Shout “FIRE!”')}
btnFx(micBtn,toggleMic);
btnFx(document.getElementById('vox'),()=>{
  const top=SYN?ranked.slice(0,8):[];
  if(!clips&&!top.length){say('This device has no voices to choose from.');return}
  if(clips&&useClips&&top.length){useClips=false;voice=top[0]}
  else if(!useClips){const i=top.indexOf(voice)+1;if(clips&&i>=top.length)useClips=true;else voice=top[i%top.length]}
  if(voice)basePitch=voiceScore(voice)>=30?.92:.8;
  try{localStorage.setItem('pw-voice',useClips?'recorded':voice.name)}catch(e){}
  heard.textContent='🗣️ '+(useClips?'Pirate voice':voice.name.replace(/\s*\(.*\)/,''));heard.classList.add('show');clearTimeout(heardT);heardT=setTimeout(()=>heard.classList.remove('show'),2500);
  say('Ahoy! This be my pirate voice, Captain!');
});

function onMotion(e){
  const g=e.accelerationIncludingGravity;if(!g||g.x==null)return;
  gotMotion=true;
  if(Math.hypot(g.x,g.y)<3.5)return; // lying flat: keep the last angle
  const raw=Math.atan2(g.x,-g.y);
  if(base==null)base=raw;
  let a=wrap(raw-base)*dir;
  if(Math.abs(a)<.06)a=0;
  tiltA=a;
}
addEventListener('orientationchange',()=>{base=null});

async function start(){
  initAudio();setTimeout(preloadClips,1500);if(ac&&ac.state==='suspended')ac.resume();
  try{
    if(window.DeviceMotionEvent&&typeof DeviceMotionEvent.requestPermission==='function'){
      const r=await DeviceMotionEvent.requestPermission();if(r==='granted')addEventListener('devicemotion',onMotion);
    }else addEventListener('devicemotion',onMotion);
  }catch(e){}
  try{const el=document.documentElement;(el.requestFullscreen||el.webkitRequestFullscreen).call(el).catch?.(()=>{})}catch(e){}
  try{navigator.wakeLock&&navigator.wakeLock.request('screen').catch(()=>{})}catch(e){}
  document.getElementById('start').style.display='none';document.body.classList.add('sailing');
  running=true;S.bell();say('Ahoy Captain! '+(GREET[HOLI]?GREET[HOLI]+' ':'')+'Turn the wheel to steer the ship!',GREET[HOLI]?'⚓ '+GREET[HOLI]+' ⚓':'⚓ Ahoy, Captain! ⚓');
  setTimeout(()=>{tiltOn=gotMotion;if(!tiltOn){const h=document.getElementById('hint');h.classList.add('show');setTimeout(()=>h.classList.remove('show'),6000)}},1500);
}
document.getElementById('go').addEventListener('click',start);
document.addEventListener('visibilitychange',()=>{if(!ac)return;document.hidden?ac.suspend():ac.resume()});

/* ---------- holidays ---------- */
function easterDay(y){const a=y%19,b=Math.floor(y/100),c=y%100,d=Math.floor(b/4),e=b%4,f=Math.floor((b+8)/25),g=Math.floor((b-f+1)/3),h=(19*a+b-d-g+15)%30,i=Math.floor(c/4),k=c%4,l=(32+2*e+2*i-h-k)%7,m=Math.floor((a+11*h+22*l)/451),mo=Math.floor((h+l-7*m+114)/31),da=((h+l-7*m+114)%31)+1;return new Date(y,mo-1,da)}
// which holiday it is today (add ?holiday=christmas, halloween, easter, newyear or july4 to the address to preview one)
const HOLI=(()=>{let q='';try{q=new URLSearchParams(location.search).get('holiday')||''}catch(e){}if(q)return q==='none'?'':q;
  const d=new Date(),m=d.getMonth()+1,day=d.getDate();
  if(m===12&&day<=30)return'christmas';if((m===12&&day===31)||(m===1&&day===1))return'newyear';if(m===10)return'halloween';if(m===7&&day<=7)return'july4';
  const diff=(d-easterDay(d.getFullYear()))/864e5;if(diff>-15&&diff<8)return'easter';return''})();
const HEV={christmas:['santa','presents'],halloween:['ghosts','pumpkins'],easter:['bunny','eggs'],newyear:['fireworks'],july4:['fireworks']};
const HOLIDAY_EVENTS=['santa','presents','ghosts','pumpkins','bunny','eggs','fireworks'];
const GREET={christmas:'Merry Christmas, Captain!',halloween:'Happy Halloween, Captain!',easter:'Happy Easter, Captain!',newyear:'Happy New Year, Captain!',july4:'Happy Fourth of July, Captain!'};

/* ---------- the parrot talks when you tap it ---------- */
let parrotHop=0,parrotAt=-9,lastLine='';
const POLLY=['Squawk! Hello, Captain!','Polly wants a cracker!','Pieces of eight! Pieces of eight!','Who is a pretty bird? Me! Squawk!','Arrr! I am a pirate parrot!','Tickle tickle! Ha ha ha!',
  'Land ho! Just kidding! Squawk!','Yo ho ho!','I love you, Captain! Squawk!','Shiver me feathers!','Steer the ship, Captain!','Boom boom! Fire the cannon!','Look at the waves! Wheee!'];
const POLLY_HOLI={christmas:['Ho ho ho! Squawk!','Jingle bells! Jingle bells!','Santa is coming! Squawk!'],halloween:['Boo! Did I scare you? Squawk!','Trick or treat! Squawk!','Spooky spooky!'],
  easter:['Hop hop hop! Squawk!','I love Easter eggs!','Where is the bunny?'],newyear:['Happy New Year! Squawk!','Boom! Fireworks!'],july4:['Fireworks! Boom boom!','Happy Fourth of July!']};
function parrotSay(txt){showBubble(txt.replace(/^Squawk! /,'').replace(/ Squawk!$/,''));if(!SYN&&!clips)return;try{speak(txt,true)}catch(e){}}
function parrotTalk(){
  if(performance.now()-parrotAt<700)return;parrotAt=performance.now();parrotFlap=1.6;parrotHop=1;S.squawk();
  FX.feathers();
  let pool=POLLY.slice();if(HOLI&&POLLY_HOLI[HOLI])pool=pool.concat(POLLY_HOLI[HOLI],POLLY_HOLI[HOLI]);
  if(snow>0)pool.push('Brrr! My feathers are cold!','Snow! Snow! Squawk!');if(hurricane>0)pool.push('Hold on to your hat! Squawk!');if(fires.length)pool.push('Fire! Splash it! Squawk!');
  let line=pick(pool);if(lastLine&&Math.random()<.25)line='Squawk! '+lastLine;
  hush();parrotSay(line);
}
/* ---------- loop ---------- */
function update(dt){
  t+=dt;fireCD-=dt;
  if(!dragging)drag-=drag*.35*dt;
  tiltSm+=(tiltA-tiltSm)*Math.min(1,dt*12);
  const steer=clamp(tiltSm+drag,-1.8,1.8);
  heading=wrap(heading+steer*.6*dt);
  if(t>nextEvent)nextEv();
  shake=Math.max(0,shake-dt*1.5);flash=Math.max(0,flash-dt*3);lava=Math.max(0,lava-dt*.12);rainbow=Math.max(0,rainbow-dt);
  if(storm>0){storm-=dt;if(Math.random()<dt*.35){flash=1;S.thunder();FX.bolt()}}
  for(const o of objs){
    o.d-=(speed+(o.vd||0))*dt;o.b+=(o.vb||0)*dt;
    if(o.home&&!o.sink)o.b+=Math.sign(wrap(heading-o.b))*o.home*dt;
    if(o.sink){o.sink+=dt*.6;if(o.sink>2)o.gone=1}
    if(o.life&&(o.life-=dt)<0)o.gone=1;
    if(o.kind==='rock'){o.z-=dt*.9;if(o.z<=0){o.gone=1;FX.splash(o,14,null,1.8);S.splash(.8)}}
    if(o.kind==='volcano'&&o.erupt>0)o.erupt-=dt;
    if(o.kind==='whale'){o.spout-=dt;if(o.spout<0&&View.onScreen(o)){o.spout=2.6;S.blow();o.blow=1}}
    if(o.kind==='pirates'&&!o.sink){o.fire-=dt;if(o.fire<0&&o.d<70){o.fire=R(2,3.2);S.boom(.4);o.bang=1;const b=heading+R(-.3,.3),d=R(8,22);setTimeout(()=>{FX.splash({kind:'bottle',b,d},16,null,1.6);S.splash(.7)},700)}}
    if(o.onHit&&!o.hit&&!o.sink&&near(o,o.hitW||.2)){o.hit=1;o.onHit(o)}
    if(o.kind==='present'&&o.z>0){o.z-=dt*.6;if(o.z<=0){o.z=0;FX.splash(o,8);S.splash(.4)}}
    if(o.kind==='tornado'&&!o.hit&&!o.said&&o.d<-2){o.said=1;addGold(3);FX.coins(6);say('Phew! You steered around the tornado! Good job, Captain!','🌪️ Phew! 🌪️')}
    if(o.d<-8||o.d>130)o.gone=1;
  }
  for(const b of balls){b.d+=60*dt;
    for(const o of objs)if(o.shoot&&!o.gone&&!o.sink&&!b.done&&Math.abs(wrap(o.b-b.b))<.1+.06*(o.size||1)&&Math.abs(o.d-b.d)<8){b.done=1;o.onShot(o)}
    if(!b.done&&b.d>60){b.done=1;FX.splash({kind:'bottle',b:b.b,d:b.d-2},14,null,1.5);S.splash(.5)}}
  balls=balls.filter(b=>!b.done);
  objs=objs.filter(o=>{if(o.gone)View.drop(o);return!o.gone});
  if(!objs.some(o=>o.danger)&&!fires.length)document.getElementById('fire').classList.remove('glow');
  parrotFlap=Math.max(0,parrotFlap-dt);parrotHop=Math.max(0,parrotHop-dt*2.5);
  if(hurricane>0){hurricane-=dt;if(hurricane<=0){addGold(4);FX.coins(10);S.fanfare();say('We sailed through the hurricane! Hooray, Captain!','🌀 Safe! 🎉')}}
  if(snow>0){snow-=dt;snowDepth=Math.min(1,snowDepth+dt/9);if(snow<=0)say('The blizzard is over! Look, snow on our ship!','⛄ Snowy ship! ⛄')}else snowDepth=Math.max(0,snowDepth-dt/40);
  if(spin>0){spin-=dt;heading=wrap(heading+dt*5.5);shake=Math.max(shake,.25)}
  if(sleigh){if(t-sleigh.t0>11.5)sleigh=null;else if(t>sleigh.drop){sleigh.drop=t+1.2;if(Math.abs(sleigh.a)<.75){objs.push(presentObj(heading+sleigh.a,R(46,62),1));S.jingle()}}}
  for(const o of objs)if(o.hop>0)o.hop-=dt*2.2;fireTick(dt);
}
const arrow=document.getElementById('arrow');
function step(now){
  const real=(now-last)/1000||0,dt=Math.min(.05,real);last=now;
  if(running)update(dt);else t+=dt;
  View.render({t,heading,speed,sailing:running,tilt:tiltOn?tiltSm:0,drag,shake,flash,storm,hurricane,snow,snowDepth,lava,rainbow,rainbowB,objs,balls,fires,sleigh,flap:parrotFlap,hopP:parrotHop,talking},dt,real);
  arrow.style.transform='rotate('+clamp(tiltSm+drag,-1.6,1.6)*.6+'rad)';
  requestAnimationFrame(step);
}
const go=document.getElementById('go');
View.load(p=>go.textContent='Loading… '+Math.round(p*100)+'%').then(()=>{
  View.init(cv,HOLI);addEventListener('resize',resize);resize();go.textContent='Set sail! ⛵';go.disabled=false;document.body.classList.add('ready');requestAnimationFrame(step);
}).catch(e=>{console.error(e);go.textContent='Could not load. Tap to try again';go.disabled=false;go.onclick=()=>location.reload()});
window.pirate={go:n=>EV[n](),clear:()=>{objs.forEach(View.drop);objs=[];fires=[];storm=hurricane=snow=lava=rainbow=0;sleigh=null},hold:v=>{running=!v},add:o=>{o.b=heading+o.b;objs.push(o)},peek:()=>objs.map(o=>[o.kind,o.px,o.py,o.psz,o.d]),start,hear:w=>hearWords(w),skip:v=>{t+=v;nextEvent+=v},
  names:()=>Object.keys(EV),tilt:v=>{tiltOn=true;tiltA=v},stats:View.stats,run:(s,dt=1/30)=>{for(let i=0;i<s/dt;i++){update(dt);View.render({t,heading,speed,sailing:true,tilt:tiltOn?tiltSm:0,drag,shake,flash,storm,hurricane,snow,snowDepth,lava,rainbow,rainbowB,objs,balls,fires,sleigh,flap:parrotFlap,hopP:parrotHop,talking},dt,0)}},calm:()=>{nextEvent=1e9},set:o=>{if('snowDepth'in o)snowDepth=o.snowDepth;if('heading'in o)heading=o.heading}};
