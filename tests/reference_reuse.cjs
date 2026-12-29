const fs=require("node:fs"),vm=require("node:vm"),assert=require("node:assert/strict");
const src=p=>fs.readFileSync(require("path").join(__dirname,"..","js",p+".js"),"utf8");
const fields={"nc-numero":{},"nc-ref":{}};
let next=3;
const env={setTimeout: (f,ms)=>setTimeout(f,ms).unref(),navigator:{onLine:true},document:{getElementById:id=>fields[id]},rows:[],
 CAEKOperateurs:{token:()=>true}, CAEKServer:{configured:()=>true,nextRef:async()=>({ok:true,n:next})}};
env.window=env;
vm.createContext(env);
vm.runInContext(src("db").replace("function getAllCoulages() {","function getAllCoulages() { return Promise.resolve(rows);"),env);
env.CAEKDB.refExists=async ref=>env.rows.some(c=>c.ref===ref);
vm.runInContext(src("nouveau").replace("return { init: init, refresh: refresh };","return {choose:setActiveCode};"),env);
const row=n=>({ref:"RIFF"+String(n).padStart(3,"0"),codeProjet:"RIFF"});
async function check(n){
 env.CAEKNouveau.choose("RIFF");
 await new Promise(setImmediate);
 assert.equal(fields["nc-ref"].textContent,row(n).ref);
}
(async()=>{
 assert.equal(await env.CAEKDB.peekNextNumero("API"),75);
 assert.equal(await env.CAEKDB.peekNextNumero("ECPM"),159);
 env.rows=[row(1),row(2),row(3)];
 await check(4);
 env.rows.pop();
 assert.equal(await env.CAEKDB.getCompteur("RIFF"),2);
 await check(3);
 env.rows.push(row(3)); await check(4);
 env.rows.splice(1,1);next=2;await check(2);
 next=8;await check(8);
 env.rows.push(row(8));await check(9);
 env.navigator.onLine=false;await check(2);
 console.log("OK : suppressions, numéros libres, autre poste, brouillons locaux et mode hors ligne");
})().catch(e=>{console.error(e);process.exitCode=1});
