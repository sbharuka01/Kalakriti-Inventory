/* Cloud connection and authentication. Public config only; database.sql enforces ownership. */
(function(){
  "use strict";
  const cfg=window.KALAKRITI_CONFIG||{},url=String(cfg.supabaseUrl||"").trim().replace(/\/$/,""),key=String(cfg.publishableKey||"").trim();
  const knownPublicKey=key.startsWith("sb_publishable_")||key.split(".").length===3;
  // If a legacy JWT key is used, reject known privileged roles.
  function publicKeyOK(){if(!knownPublicKey||key.startsWith("sb_secret_"))return false;if(key.startsWith("sb_publishable_"))return true;try{return JSON.parse(atob(key.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))).role==="anon"}catch{return false}}
  const configured=/^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(url)&&publicKeyOK(),sessionKey="kalakriti-session-"+url;
  let session=null,demo=false,demoState=null,refreshing=null,photoCache={};
  function persist(s){session=s;try{s?localStorage.setItem(sessionKey,JSON.stringify(s)):localStorage.removeItem(sessionKey)}catch{}}
  function readSession(){try{return JSON.parse(localStorage.getItem(sessionKey))}catch{return null}}
  async function request(path,body,token,method='POST'){
    const headers={"apikey":key,"Content-Type":"application/json"};if(token)headers.Authorization="Bearer "+token;
    const response=await fetch(url+path,{method,headers,body:JSON.stringify(body)});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){const e=new Error(data.message||data.msg||data.error_description||"Cloud request failed ("+response.status+").");e.status=response.status;throw e}
    return data;
  }
  async function login(email,password){if(!configured)throw Error("Set your Supabase URL and public key in config.js.");const s=await request("/auth/v1/token?grant_type=password",{email,password});persist({...s,expires_at:s.expires_at||Math.floor(Date.now()/1000)+s.expires_in});return s.user}
  async function refresh(){
    if(refreshing)return refreshing;
    if(!session?.refresh_token)throw Error("Please sign in again.");
    refreshing=(async()=>{const s=await request("/auth/v1/token?grant_type=refresh_token",{refresh_token:session.refresh_token});persist({...s,expires_at:s.expires_at||Math.floor(Date.now()/1000)+s.expires_in});return s})().catch(e=>{persist(null);throw e}).finally(()=>refreshing=null);return refreshing;
  }
  async function rpc(name,args){
    if(!session)throw Error("Sign in first.");if(session.expires_at<Math.floor(Date.now()/1000)+60)await refresh();
    try{return await request("/rest/v1/rpc/"+name,args,session.access_token)}catch(e){if(e.status===401){await refresh();return request("/rest/v1/rpc/"+name,args,session.access_token)}throw e}
  }
  async function restore(){if(!configured)return null;session=readSession();if(!session)return null;try{if(session.expires_at<Math.floor(Date.now()/1000)+60)await refresh();return session.user}catch{return null}}
  async function logout(){if(demo){demo=false;demoState=null;return}try{if(session)await request("/auth/v1/logout",{},session.access_token)}catch{}finally{persist(null);photoCache={}}}
  function startDemo(){demo=true;demoState=Calc.empty();demoState.role="owner";demoState.photos={};demoState.settings.address="Demo shop – not a real invoice";demoState.products=[{id:"sample1",code:"DEMO-01",supplierCode:"",name:"Sample flower bunch",unit:"PCS",pack:12,cost:300,retailMarkup:45,wholesaleMarkup:25,hsn:"",reorder:null,opening:27,openingDate:Calc.today(),gst:0},{id:"sample2",code:"DEMO-02",supplierCode:"",name:"Sample decorative hanging",unit:"LINE",pack:10,cost:250,retailMarkup:40,wholesaleMarkup:20,hsn:"",reorder:null,opening:3,openingDate:Calc.today(),gst:0}];}
  async function load(knownRevision){if(demo)return structuredClone(demoState);const s=await rpc("kalakriti_load",{});if(knownRevision===undefined||s.revision!==knownRevision||!Object.keys(photoCache).length){try{photoCache=await rpc("kalakriti_photos",{})}catch{/* Retain already loaded photos if the image request fails. */}}return {...s,photos:photoCache}}
  async function changePassword(password){if(demo)throw Error("Sign in to change your password.");if(!session)throw Error("Sign in first.");if(session.expires_at<Math.floor(Date.now()/1000)+60)await refresh();return request("/auth/v1/user",{password},session.access_token,"PUT")}
  async function team(action,email=""){if(demo)return action==="list"?[]:Promise.reject(Error("Team access is available after sign-in."));return rpc("kalakriti_team",{action_name:action,staff_email:email})}
  async function save(revision,action,payload){if(demo){if(demoState.revision!==revision)throw Error("Refresh your inventory.");demoState=Calc.apply(demoState,action,payload);if(action==="import")for(const p of payload)if(p.photo)demoState.photos[p.id]=p.photo;if(action==="product"&&payload.photo!==undefined)demoState.photos[payload.id]=payload.photo;return structuredClone(demoState)}const s=await rpc("kalakriti_mutate",{expected_revision:revision,action_name:action,payload});if(action==="import"||action==="product"&&Object.hasOwn(payload,"photo")||action==="settings"&&Object.hasOwn(payload,"logoImage")){try{photoCache=await rpc("kalakriti_photos",{})}catch{}}return {...s,photos:photoCache}}
  window.DB={configured,restore,login,logout,startDemo,load,save,team,changePassword,isDemo:()=>demo};
})();
