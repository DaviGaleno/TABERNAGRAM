/* eslint-disable @typescript-eslint/no-explicit-any */
import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { createServerSupabase } from "@/lib/supabase/server";

async function ResultsContent(){
  await connection();
  let cards:any[]=[];
  const configured=process.env.NEXT_PUBLIC_SUPABASE_URL&&process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(configured){
    const supabase=await createServerSupabase();
    const {data}=await supabase.from("results").select("*,categories(name,kind,position),winner_nominee_ids").order("categories(position)");
    if(data) cards=data;
  }
  return <main className="app-page"><header className="inner-nav"><Link href="/" className="brand">TABERNAGRAM</Link><nav><Link href="/voting">Votação</Link><Link href="/ceremony">Cerimônia</Link></nav></header><div className="panel-wrap"><h1 className="panel-title">Hall da Fama</h1><p className="panel-lead">Os resultados oficiais da primeira edição.</p>{cards.length===0?<div className="admin-card"><p>{configured?"Os resultados ainda não foram publicados pela organização.":"Configure o Supabase para publicar os resultados."}</p></div>:<div className="result-grid">{cards.map((card:any)=><article className="result-card" key={card.category_id}><h3>{card.categories?.name}</h3><strong>{card.rankings?.[0]?.name||"Sem votos"}</strong><p>{card.rankings?.[0]?.votes||0} votos · {card.rankings?.[0]?.percentage||0}%</p>{card.winner_nominee_ids?.length>1&&<span className="tie">Empate</span>}</article>)}</div>}</div></main>
}

export default function ResultsPage(){
  return (
    <Suspense fallback={<main className="app-page"><div className="panel-wrap"><h1 className="panel-title">Hall da Fama</h1><p className="panel-lead">Carregando resultados oficiais...</p></div></main>}>
      <ResultsContent />
    </Suspense>
  );
}
