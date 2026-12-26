globalThis.HDBG=1;const l=console.log,[x,z,r]=process.argv.slice(2).map(Number);console.log=(...a)=>{if(a[0]!=='head'||Math.hypot(a[1]-x,a[2]-z)<r)l(...a);};
const {place}=await import('./h.mjs');await place(x+','+z,60);
