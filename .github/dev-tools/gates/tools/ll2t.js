const [lon,lat]=process.argv.slice(2).map(Number);const N=16384;const r=lat*Math.PI/180;
console.log(Math.floor((lon+180)/360*N)+' '+Math.floor((1-Math.log(Math.tan(r)+1/Math.cos(r))/Math.PI)/2*N));
