// En la práctica no se inicializan Firebase, autenticación ni su caché.
const motor=await import('./practica.js');
export const {db,configIncompleta,login,logout,onAuthChange,doc,collection,getDoc,getDocs,
  onSnapshot,runTransaction,serverTimestamp,writeBatch,updateDoc,query,where,getDocsFromServer}=motor;
