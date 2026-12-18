import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

type Frames = Record<'expand' | 'collapse', Record<string, number>[]>;
const files = [
    ['Mention', 'mention'],
    ['Attachment', 'attached'],
    ['Failed send', 'failed'],
    ['Restored draft', 'restored'],
];

interface Findings {
    commandLines: number;
    maxError: number;
    edgeError: number;
    wideHeight: number;
    longCropped: boolean;
}
export function writeComposerReplay(
    output: string,
    times: number[],
    electron: Frames,
    nova: Frames,
    findings: Findings
) {
    const rows = files
        .map(
            ([label, key]) => `<tr><th>${label}</th>
        <td><a href="electron-recovery-${key}.png">Electron</a></td>
        <td><a href="nova-recovery-${key}.png">Nova</a></td></tr>`
        )
        .join('');
    const frames = JSON.stringify({ times, electron, nova });
    writeFileSync(
        join(output, 'index.html'),
        `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Haus Nova · Composer motion</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#f5f5f6;color:#18181b;font:14px/1.5 -apple-system,BlinkMacSystemFont,sans-serif}
main{width:min(1180px,96%);margin:4vh auto 60px}h1{font-size:26px;letter-spacing:-.6px;margin:6px 0}
p,small,output{color:#555560}p{margin:3px 0 20px}header{display:flex;align-items:center;gap:12px;justify-content:space-between;flex-wrap:wrap}
header p{margin-bottom:4px}.pair{background:white;border:1px solid #dfdfe4;border-radius:18px;margin:16px 0;overflow:hidden}
figure{margin:0;overflow:hidden;padding:14px}figure+figure{border-top:1px solid #eeeef1}
figcaption,nav{display:flex;gap:8px;align-items:center;flex-wrap:wrap}figcaption{justify-content:space-between;padding:0 6px}
output,time{font:12px ui-monospace,SFMono-Regular,monospace;font-variant-numeric:tabular-nums}
img{display:block;width:100%;height:auto;margin-top:4px}
button,select{background:white;border:1px solid #d6d6dc;font:inherit;color:inherit;padding:6px 12px;cursor:pointer;border-radius:10.8px}
[aria-pressed=true]{background:#18181b;color:white;border-color:transparent}
input[type=range]{flex:1;min-width:120px;accent-color:#0075dc;cursor:pointer}time{width:60px}
nav{padding:0 3px}#play{background:#006bcf;color:white;border:none;min-width:76px}nav+small{display:block;margin:14px 3px}
details{border-top:1px solid #dddde1;margin-top:20px;padding:12px 3px}summary{cursor:pointer;font-weight:600}
table{margin:12px 0;text-align:left}th,td{padding:3px 30px 3px 0}a{color:#0064bc}
@supports(corner-shape:superellipse(1.5)){button,.pair,select{corner-shape:superellipse(1.5)}}
</style></head><body><main>
<header><div><small>Haus Nova / Daily chat</small><h1>Composer motion</h1>
<p>Shift + Return adds a line. Backspace removes it.</p></div>
<div role="group" aria-label="Direction">
<button id="expand" aria-pressed="true">Expand</button>
<button id="collapse" aria-pressed="false">Collapse</button>
</div></header>
<section class="pair" aria-label="Captured frames">
<figure><figcaption><b>Haus · Electron</b><output id="em"></output></figcaption><img id="e" alt="Electron composer"></figure>
<figure><figcaption><b>Haus Nova · Metal and TextKit</b><output id="nm"></output></figcaption><img id="n" alt="Native composer"></figure>
</section>
<nav aria-label="Replay controls">
<button id="play">Play</button>
<select id="speed" aria-label="Playback speed"><option value="1">1×</option><option value=".25" selected>¼×</option><option value=".1">⅒×</option></select>
<input id="scrub" type="range" value="0" min="0" max="${times.length - 1}" aria-label="Animation frame">
<time id="clock"></time></nav>
<small>The two animation clocks were paused at the same intervals. These frames measure layout and rendering. They cannot measure display frame rate.</small>
<p>Largest layout difference across all samples <b>${findings.maxError.toFixed(4)} pt</b>. The corner edges at rest differ by up to <b>${findings.edgeError} pt</b> in the 2× captures.</p>
<details><summary>Input and recovery evidence</summary><table><tbody>
<tr><th>Command + Return</th><td><a href="electron-command.png">Electron · ${findings.commandLines} ${findings.commandLines === 1 ? 'line' : 'lines'}</a></td><td><a href="nova-instant.png">Nova · 2 lines</a></td></tr>
<tr><th>49 lines</th><td><a href="electron-long.png">Electron</a></td><td><a href="nova-long.png">Nova</a></td></tr>
<tr><th>Disabled Send</th><td><a href="electron-cleared.png">Electron</a></td><td><a href="nova-clearing.png">Nova at 45 ms</a> · <a href="nova-cleared.png">At rest</a></td></tr>
${rows}</tbody></table>
<p>Nova blends the curve as the shell expands and keeps the first line visible on collapse. Both clients support Shift + Return. Nova also accepts Command + Return. Return sends.</p>
<p>After widening the window, the Electron composer measured ${findings.wideHeight.toFixed(1)} pt. Nova returned to the 46 pt single line. ${findings.longCropped ? 'A long draft expanded above the Electron window. ' : ''}Nova scrolls the draft so the conversation stays visible.</p>
<p>Inspect the <a href="nova-interrupted.png">interrupted expansion</a>, <a href="nova-reversed.png">first frame after a reversal</a>, <a href="nova-file-opening.png">attachment opening</a> and <a href="nova-long-caption.png">minimum window with a long caption</a>.</p>
<a href="result.json">Journey result</a> · <a href="electron-composer.json">Electron measurements</a> · <a href="composer.json">Nova measurements</a></details>
</main><script>
const {times,electron,nova}=${frames};
const $=id=>document.getElementById(id), scrub=$('scrub'), play=$('play');
let mode='expand', raf=0;
for(const client of ['electron','nova']) for(const name of ['expand','collapse']) for(const t of times){
  const img=new Image(); img.src=client+'-'+name+'-'+t+'.png';
}
function show(index){
  scrub.value=index;
  const t=times[index];
  $('clock').textContent=t+' ms';
  scrub.setAttribute('aria-valuetext',t+' milliseconds');
  for(const [id,client,frames] of [['e','electron',electron],['n','nova',nova]]){
    const box=frames[mode][index];
    $(id).src=client+'-'+mode+'-'+t+'.png';
    const curve=box.roundness===1?'Round':box.roundness===0?'Squircle':'Blending';
    const send=box.sendRoundness===1?'round':'squircle';
    $(id+'m').textContent='Height '+box.height.toFixed(2)+' pt   ·   '+curve+' '+box.radius.toFixed(2)+' pt   ·   Send '+send+' '+box.sendRadius+' pt';
  }
}
function stop(){cancelAnimationFrame(raf);raf=0;play.textContent='Play'}
function start(){
  const first=Number(scrub.value)===times.length-1?0:Number(scrub.value);
  const begin=performance.now(), speed=Number($('speed').value);
  play.textContent='Pause';
  function tick(now){
    const t=times[first]+(now-begin)*speed;
    const next=times.findLastIndex(v=>v<=t);
    if(next>=0)show(next);
    if(next===times.length-1)stop();else raf=requestAnimationFrame(tick);
  }
  raf=requestAnimationFrame(tick);
}
play.onclick=()=>raf?stop():start();
scrub.oninput=()=>{stop();show(Number(scrub.value))};
$('speed').onchange=stop;
for(const name of ['expand','collapse']) $(name).onclick=()=>{
  stop(); $('expand').setAttribute('aria-pressed',name==='expand');$('collapse').setAttribute('aria-pressed',name==='collapse');
  mode=name;show(0);
};
show(0);
</script></body></html>`
    );
}
