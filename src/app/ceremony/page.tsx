/* eslint-disable @typescript-eslint/no-explicit-any, react-hooks/set-state-in-effect, react-hooks/exhaustive-deps */
"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/browser";

export default function CeremonyPage(){
  const router=useRouter();
  const supabase=createClient();
  const [rows,setRows]=useState<any[]>([]);
  const [index,setIndex]=useState(0);
  const [phase,setPhase]=useState<"intro"|"category"|"winner">("intro");
  const [error,setError]=useState("");

  useEffect(()=>{
    if(!supabase){setError("Configure o Supabase.");return;}
    supabase.from("ceremony_settings").select("released").eq("id",true).single().then(({data,error})=>{
      if(error||!data?.released){setError("A cerimônia ainda não foi liberada pela organização.");return;}
      supabase.from("results").select("*,categories(name,kind,position)").order("categories(position)").then(({data,error})=>{
        if(error)setError(error.message); else setRows(data||[]);
      });
    });
  },[supabase]);

  useEffect(()=>{
    if(!rows.length)return;
    setPhase("category");
    const candidate=setTimeout(()=>setPhase("winner"),7000);
    return ()=>clearTimeout(candidate);
  },[index,rows]);

  useEffect(()=>{
    if(!rows.length || phase!=="winner") return;
    const next=setTimeout(advance,9000);
    return ()=>clearTimeout(next);
  },[phase,index,rows]);

  useEffect(()=>{
    if(!rows.length || index<rows.length) return;
    const home=setTimeout(()=>router.replace("/"),6000);
    return ()=>clearTimeout(home);
  },[index,rows.length,router]);

  function advance(){ if(index<rows.length-1)setIndex(v=>v+1); else setIndex(rows.length); }

  if(error)return <main className="app-page"><header className="inner-nav"><Link href="/" className="brand">TABERNAGRAM</Link></header><div className="panel-wrap"><h1 className="panel-title">Cerimônia</h1><p className="error">{error}</p></div></main>;
  if(!rows.length)return <main className="ceremony"><div className="ceremony-content"><h2>A cerimônia aguarda os resultados</h2></div></main>;
  if(index>=rows.length)return <main className="ceremony"><div className="ceremony-content"><p className="eyebrow">TABERNAGRAM · primeira edição</p><h2>Obrigado por votar</h2><p>Sua participação fez parte desta noite inesquecível.</p><p>Voltando ao início em alguns segundos…</p><Link className="gold-button" href="/">Voltar agora</Link></div></main>;
  const row=rows[index]; const winners=(row.rankings||[]).filter((r:any)=>row.winner_nominee_ids?.includes(r.nominee_id));
  return <main className="ceremony" onDoubleClick={advance}><div className="ceremony-content">
    {phase==="category"?<><p className="eyebrow">categoria {index+1} de {rows.length}</p><h2>{row.categories?.name}</h2><div>{(row.rankings||[]).map((r:any)=><span className="ceremony-candidate" key={r.nominee_id}>{r.name}</span>)}</div></>:<><p className="eyebrow">e o vencedor é</p><h2>{winners.map((w:any)=>w.name).join(" & ")||"Sem votos"}</h2>{winners[0]&&<p>{winners[0].votes} votos · {winners[0].percentage}%</p>}<button className="primary" onClick={advance}>{index===rows.length-1?"Encerrar cerimônia":"Próxima categoria"}</button></>}
  </div></main>
}
