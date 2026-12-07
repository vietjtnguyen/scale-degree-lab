// Only the latest successful import is retained, as its original bytes.
// IndexedDB avoids base64 overhead and the small localStorage quota.
const DB='scale-degree-lab.workspace',STORE='imports',KEY='latest';
const SETTINGS='scale-degree-lab.settings.v1';
export function readSettings(storage){
  try{
    const value=JSON.parse((storage??localStorage).getItem(SETTINGS));
    return value&&typeof value==='object'?value:{};
  }catch{return {}}
}
export function writeSettings(settings,storage){
  try{(storage??localStorage).setItem(SETTINGS,JSON.stringify(settings));return true}catch{return false}
}
function openDb(){
  return new Promise((resolve,reject)=>{
    const request=indexedDB.open(DB,1);
    request.onupgradeneeded=()=>request.result.createObjectStore(STORE);
    request.onsuccess=()=>resolve(request.result);
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('Browser storage is blocked'));
  });
}
async function run(mode,action){
  const db=await openDb();
  try{
    return await new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,mode),request=action(tx.objectStore(STORE));
      tx.oncomplete=()=>resolve(request.result);
      tx.onabort=tx.onerror=()=>reject(tx.error??request.error);
    });
  }finally{db.close()}
}
export const readImport=()=>run('readonly',store=>store.get(KEY));
export const writeImport=record=>run('readwrite',store=>store.put(record,KEY));
export const forgetImport=()=>run('readwrite',store=>store.delete(KEY));
export function restorePart(saved,scoreId,trackCount){
  if(saved?.id!==scoreId||!Number.isInteger(saved.part)||saved.part<0||saved.part>=trackCount)return {part:0,semitones:0,tuning:null};
  return {part:saved.part,semitones:Number.isInteger(saved.semitones)?saved.semitones:0,tuning:typeof saved.tuning==='string'?saved.tuning:null};
}
