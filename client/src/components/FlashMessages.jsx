import {useEffect,useState} from 'react';
export default function FlashMessages(){
 const [flash,setFlash]=useState(null);
 useEffect(()=>{let timer;const show=e=>{setFlash(e.detail||{type:'info',message:'Done.'});clearTimeout(timer);timer=setTimeout(()=>setFlash(null),4200);};window.addEventListener('rama:flash',show);return()=>{window.removeEventListener('rama:flash',show);clearTimeout(timer)}},[]);
 if(!flash)return null;
 return <div className={`rama-flash rama-flash-${flash.type||'info'}`} role="status"><i className={`bi bi-${flash.type==='success'?'check-circle-fill':flash.type==='error'?'exclamation-triangle-fill':'info-circle-fill'}`}/><span>{flash.message}</span><button onClick={()=>setFlash(null)} aria-label="Dismiss notification"><i className="bi bi-x-lg"/></button></div>;
}
