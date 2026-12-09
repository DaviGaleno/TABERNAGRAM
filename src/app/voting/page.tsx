/* eslint-disable @next/next/no-img-element, react-hooks/set-state-in-effect */
"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

type Nominee = { id:string; name:string; photo_url:string|null };
type Category = { id:string; name:string; description:string|null; kind:string; position:number; nominees:Nominee[] };

export default function VotingPage() {
  const supabase = createClient();
  const [token,setToken]=useState("");
  const [code,setCode]=useState("");
  const [categories,setCategories]=useState<Category[]>([]);
  const [selected,setSelected]=useState<Record<string,string>>({});
  const [current,setCurrent]=useState(0);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(false);

  useEffect(()=>{
    const saved=localStorage.getItem("tabernagram_voter");
    if(saved){ try { const value=JSON.parse(saved); setToken(value.token); setSelected(value.selected||{}); } catch {} }
  },[]);

  async function enter() {
    setError(""); setLoading(true);
    if(!supabase){setError("Configure NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY.");setLoading(false);return;}
    const {data,error}=await supabase.rpc("validate_voter_code",{p_code:code.trim()});
    if(error || !data?.[0]){setError(error?.message==="Código inválido"?"Código não reconhecido ou revogado.":error?.message||"Código não reconhecido.");setLoading(false);return;}
    const nextToken=data[0].session_token;
    setToken(nextToken);
    const cats=await supabase.from("categories").select("id,name,description,kind,position,nominees(id,name,photo_url)").eq("active",true).order("position");
    if(cats.error){setError(cats.error.message);setLoading(false);return;}
    setCategories((cats.data as Category[])||[]);
    localStorage.setItem("tabernagram_voter",JSON.stringify({token:nextToken,selected:{}}));
    setLoading(false);
  }

  async function choose(nomineeId:string){
    if(!supabase || !token) return;
    const category=categories[current];
    setSelected(v=>({...v,[category.id]:nomineeId}));
    const next={...selected,[category.id]:nomineeId};
    localStorage.setItem("tabernagram_voter",JSON.stringify({token,selected:next}));
    const {error}=await supabase.rpc("cast_vote",{p_session_token:token,p_category_id:category.id,p_nominee_id:nomineeId});
    if(error) setError(error.message);
  }

  return (
    <main className="app-page">
      <header className="inner-nav"><Link href="/" className="brand">TABERNAGRAM</Link><nav><Link href="/results">Hall da Fama</Link><Link href="/admin">Organização</Link></nav></header>
      {!token ? (
        <div className="login-card">
          <h1 className="panel-title">Sua entrada</h1>
          <p className="panel-lead">Digite o código individual recebido pela organização.</p>
          <div className="field"><label>Código de acesso</label><input value={code} onChange={e=>setCode(e.target.value.toUpperCase())} placeholder="EXEMPLO-2026" /></div>
          {error && <p className="error">{error}</p>}
          <button className="primary" onClick={enter} disabled={loading}>{loading?"Validando…":"Entrar na votação"}</button>
        </div>
      ) : categories.length===0 ? (
        <div className="panel-wrap"><h1 className="panel-title">Prepare sua lista</h1><p className="panel-lead">Nenhuma categoria ativa foi encontrada. Aguarde a organização publicar o evento.</p></div>
      ) : (
        <div className="panel-wrap">
          <div className="progress"><span style={{width:`${(Object.keys(selected).length/categories.length)*100}%`}} /></div>
          <p className="panel-lead">{Object.keys(selected).length} de {categories.length} categorias respondidas</p>
          <h1 className="panel-title">{categories[current].name}</h1>
          {categories[current].description && <p className="panel-lead">{categories[current].description}</p>}
          <div className="nominee-grid">
            {categories[current].nominees?.map(n=><button key={n.id} className={`nominee-card ${categories[current].kind==="custom"?"custom":""} ${selected[categories[current].id]===n.id?"selected":""}`} onClick={()=>choose(n.id)}>
              {n.photo_url && categories[current].kind==="individual" && <img src={n.photo_url} alt="" />}
              <strong>{n.name}</strong>
            </button>)}
          </div>
          <div style={{display:"flex",justifyContent:"space-between",marginTop:24}}>
            <button className="primary" disabled={current===0} onClick={()=>setCurrent(v=>v-1)}>Anterior</button>
            <button className="primary" disabled={current===categories.length-1} onClick={()=>setCurrent(v=>v+1)}>Próxima</button>
          </div>
        </div>
      )}
    </main>
  );
}
