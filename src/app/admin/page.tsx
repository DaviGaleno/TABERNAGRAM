/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

export default function AdminPage(){
  const supabase=createClient();
  const [email,setEmail]=useState(""); const [password,setPassword]=useState("");
  const [session,setSession]=useState(false); const [error,setError]=useState("");
  const [tab,setTab]=useState("Participantes");
  const [rows,setRows]=useState<any[]>([]);

  useEffect(()=>{ if(!supabase)return; supabase.auth.getSession().then(({data})=>setSession(Boolean(data.session))); },[supabase]);
  async function login(){
    if(!supabase){setError("Configure o Supabase.");return;}
    const {error}=await supabase.auth.signInWithPassword({email,password});
    if(error)setError(error.message); else setSession(true);
  }
  async function load(next:string){
    setTab(next); if(!supabase)return;
    const table=next==="Participantes"?"participants":next==="Categorias"?"categories":"settings";
    const {data,error}=await supabase.from(table).select("*").order(next==="Categorias"?"position":"sort_order",{ascending:true});
    if(error)setError(error.message); else setRows(data||[]);
  }
  useEffect(()=>{if(session)load("Participantes")},[session]);

  return <main className="app-page"><header className="inner-nav"><Link href="/" className="brand">TABERNAGRAM</Link><nav><Link href="/voting">Votação</Link><Link href="/ceremony">Cerimônia</Link></nav></header>
    {!session?<div className="login-card"><h1 className="panel-title">Organização</h1><p className="panel-lead">Acesso administrativo protegido por autenticação.</p><div className="field"><label>E-mail</label><input type="email" value={email} onChange={e=>setEmail(e.target.value)} /></div><div className="field"><label>Senha</label><input type="password" value={password} onChange={e=>setPassword(e.target.value)} /></div>{error&&<p className="error">{error}</p>}<button className="primary" onClick={login}>Entrar</button></div>:<div className="panel-wrap"><h1 className="panel-title">Painel administrativo</h1><div className="admin-grid"><aside className="admin-sidebar">{["Participantes","Categorias","Votação","Cerimônia","Resultados"].map(item=><button key={item} className={tab===item?"active":""} onClick={()=>load(item)}>{item}</button>)}</aside><section className="admin-card">{tab==="Votação"||tab==="Cerimônia"||tab==="Resultados"?<p className="panel-lead">Use as operações relacionadas ao banco: configure <code>settings</code>, calcule resultados com <code>calculate_results(false)</code> e libere a cerimônia em <code>ceremony_settings</code>.</p>:<table className="table"><thead><tr>{Object.keys(rows[0]||{}).slice(0,5).map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{rows.map(row=><tr key={row.id||row.key}>{Object.entries(row).slice(0,5).map(([k,v])=><td key={k}>{typeof v==="object"?JSON.stringify(v):String(v??"")}</td>)}</tr>)}</tbody></table>}</section></div></div>}
  </main>
}
