// En la práctica no se inicializan Firebase, autenticación ni su caché.
import { practica } from './modo.js';
const motor=practica ? await import('./practica.js') : await import('./nube.js');
export const {db,configIncompleta,login,logout,onAuthChange,doc,collection,getDoc,getDocs,
  onSnapshot,runTransaction,serverTimestamp,writeBatch,updateDoc,query,where,getDocsFromServer,orderBy,limit,startAfter}=motor;
