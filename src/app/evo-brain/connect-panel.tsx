"use client";

import { useEffect, useState } from "react";

type Device = { id:string; label:string; created_at:string; expires_at:string; revoked_at:string|null };
type ConnectResponse = { devices?:Device[]; device?:Device; token?:string; revoked?:boolean };
export type ConnectRequest = (method:"GET"|"POST"|"DELETE",id?:string,label?:string)=>Promise<ConnectResponse>;
const contextUrl="https://cqhqbucjzgijhskupnlw.supabase.co/functions/v1/evo-connect/context";

export function EvoConnectPanel({request,onClose}:{request:ConnectRequest;onClose:()=>void}) {
  const [devices,setDevices]=useState<Device[]>([]);
  const [label,setLabel]=useState("Patric's iPhone");
  const [token,setToken]=useState("");
  const [revealed,setRevealed]=useState(false);
  const [busy,setBusy]=useState(true);
  const [error,setError]=useState("");
  const [notice,setNotice]=useState("");
  useEffect(()=>{
    let active=true;
    setBusy(true);
    request("GET").then(data=>{
      if(active){setDevices(data.devices??[]);setError("");}
    }).catch((e:unknown)=>{if(active)setError(e instanceof Error?e.message:"Unable to load devices.");})
      .finally(()=>{if(active)setBusy(false);});
    return ()=>{active=false;};
  },[request]);

  async function pair(e:React.FormEvent) {
    e.preventDefault();setError("");setNotice("");setToken("");setRevealed(false);setBusy(true);
    try {
      const result=await request("POST",undefined,label.trim());
      if(!result.token || !result.device)throw new Error("The credential was not returned. Refresh your device list before retrying.");
      setDevices(current=>[result.device!,...current]);
      setToken(result.token);setNotice("Device paired. Copy your one-time credential before closing.");
    }catch(e){setError(e instanceof Error?e.message:"Pairing failed.");}
    finally{setBusy(false);}
  }
  async function revoke(id:string) {
    setError("");setNotice("");setBusy(true);
    try {
      const result=await request("DELETE",id);
      if(!result.revoked)throw new Error("Revocation was not confirmed.");
      setDevices(current=>current.map(d=>d.id===id?{...d,revoked_at:new Date().toISOString()}:d));
      setToken("");setRevealed(false);setNotice("Device access revoked.");
    }catch(e){setError(e instanceof Error?e.message:"Unable to revoke device.");}
    finally{setBusy(false);}
  }
  async function copy(text:string,message:string){
    try{await navigator.clipboard.writeText(text);setNotice(message);}
    catch{setNotice("Clipboard unavailable. Copy the value manually.");if(text.startsWith("Bearer "))setRevealed(true);}
  }
  const active=devices.filter(d=>!d.revoked_at && Date.parse(d.expires_at)>Date.now());
  return <section id="evo-connect-panel" className="evo-connect-panel" aria-labelledby="evo-connect-title">
    <div className="evo-connect-heading">
      <div><span className="evo-eyebrow">PRIVATE DEVICE CONNECTION</span><h2 id="evo-connect-title">EVO Connect</h2><p>Give Apple Shortcuts access to your approved EVO profile and live catalog index, without sharing your account password.</p></div>
      <button type="button" onClick={onClose} className="evo-connect-secondary">Close</button>
    </div>
    <div className="evo-connect-grid">
      <div className="evo-connect-card">
        <h3>1. Pair your device</h3>
        <p>Each credential is read-only, expires in 90 days and can be revoked here.</p>
        <form onSubmit={pair}>
          <label htmlFor="evo-connect-label">Device name</label>
          <div className="evo-connect-actions"><input id="evo-connect-label" value={label} onChange={e=>setLabel(e.target.value)} maxLength={50} required/><button type="submit" disabled={busy||!!token||!label.trim()}>Pair device</button></div>
        </form>
        {token && <div className="evo-connect-secret">
          <strong>Copy your credential once</strong>
          <p>It is not saved in your browser. Never share a Shortcut containing this value.</p>
          <div className="evo-connect-actions"><button type="button" onClick={()=>copy("Bearer "+token,"Authorization value copied. Paste it into the Shortcut header, then clear your clipboard.")}>Copy authorization</button><button type="button" className="evo-connect-secondary" onClick={()=>setRevealed(v=>!v)}>{revealed?"Hide credential":"Reveal credential"}</button></div>
          {revealed && <code className="evo-connect-code" data-testid="evo-connect-credential">Bearer {token}</code>}
          <button type="button" className="evo-connect-secondary" onClick={()=>{setToken("");setRevealed(false);setNotice("One-time credential cleared from this panel.");}}>I've saved it — hide permanently</button>
        </div>}
        <h3>Paired devices <small>({active.length} active)</small></h3>
        {devices.length===0?<p>{busy?"Loading devices…":"No paired devices yet."}</p>:<ul className="evo-connect-devices">{devices.map(d=>{
          const expired=Date.parse(d.expires_at)<=Date.now(), inactive=!!d.revoked_at||expired;
          return <li key={d.id}><div><strong>{d.label}</strong><small>{d.revoked_at?"Revoked":expired?"Expired":"Expires "+new Date(d.expires_at).toLocaleDateString()}</small></div>{!inactive&&<button type="button" className="evo-connect-secondary" onClick={()=>revoke(d.id)} disabled={busy} aria-label={"Revoke "+d.label}>Revoke</button>}</li>;
        })}</ul>}
      </div>
      <div className="evo-connect-card">
        <h3>2. Configure Apple Shortcuts</h3>
        <p>On your iPhone, create a private shortcut called <strong>Ask EVO</strong>.</p>
        <ol>
          <li>Add <strong>Ask for Input</strong> (Text) for your question.</li>
          <li>Add <strong>Get Contents of URL</strong>, choose GET, and use this URL:</li>
        </ol>
        <code className="evo-connect-code">{contextUrl}</code>
        <button type="button" className="evo-connect-secondary" onClick={()=>copy(contextUrl,"API URL copied.")}>Copy API URL</button>
        <ol start={3}>
          <li>Add the request header <strong>Authorization</strong>; paste the copied authorization value including Bearer.</li>
          <li>Add <strong>Use Model</strong> (Apple Intelligence where available). Provide your question and the result of Get Contents of URL as input. Ask it to use the context and flag unavailable facts.</li>
          <li>Add <strong>Show Result</strong> or <strong>Speak Text</strong>. Run it, then ask Siri to run Ask EVO.</li>
        </ol>
        <p className="evo-connect-note">The shortcut must be invoked to load EVO; ordinary Siri conversations do not automatically inherit this context. The selected model receives the portable context. Client records, private skill bodies, credentials and business account data are excluded.</p>
      </div>
    </div>
    {error&&<p className="evo-refresh-error" role="alert">{error}</p>}
    {notice&&<p className="evo-connect-notice" role="status">{notice}</p>}
  </section>;
}
