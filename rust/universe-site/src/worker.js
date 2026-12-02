import init, { BrowserMachine } from './pkg/universe_web.js';
let machine, context=0;
function report(prediction=null) {
  postMessage({ready:true,prediction,head:machine.head(),twist:machine.twist(),quality:machine.quality(),klBits:machine.kl_bits(),energySEU:machine.energy(),energyResidual:machine.energy_residual(),learningCostSEU:machine.cumulative_learning_cost(),tape:Array.from(machine.tape())});
}
try {
  await init();
  machine=new BrowserMachine(0);
  report();
  onmessage=({data})=>{
    try {
      if ('reset' in data) { const next=new BrowserMachine(data.reset); machine.free(); machine=next; context=0; report(); }
      else if(typeof data.bit==='boolean') { const p=machine.step(data.bit,context); context=((context<<1)|Number(data.bit))&7; report(p); }
    } catch(e) { postMessage({error:String(e)}); }
  };
} catch(e) { postMessage({error:String(e)}); }
