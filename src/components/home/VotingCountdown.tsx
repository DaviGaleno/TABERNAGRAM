"use client";

import { useEffect, useState } from "react";
import { CalendarDays } from "lucide-react";
import { createClient } from "@/lib/supabase/browser";

function getRemaining(closesAt: string) {
  const milliseconds = new Date(closesAt).getTime() - Date.now();
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) {
    return { days: 0, hours: 0, minutes: 0, seconds: 0, closed: true };
  }
  return {
    days: Math.floor(milliseconds / 86400000),
    hours: Math.floor(milliseconds / 3600000) % 24,
    minutes: Math.floor(milliseconds / 60000) % 60,
    seconds: Math.floor(milliseconds / 1000) % 60,
    closed: false,
  };
}

export function VotingCountdown() {
  const fallback = "2026-12-25T23:59:59-03:00";
  const [closesAt, setClosesAt] = useState(fallback);
  const [remaining, setRemaining] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0, closed: false });

  useEffect(() => {
    const supabase = createClient();
    if (supabase) {
      supabase
        .from("settings")
        .select("value")
        .eq("key", "voting")
        .single()
        .then(({ data }) => {
          if (typeof data?.value?.closes_at === "string") {
            setClosesAt(data.value.closes_at);
          }
        });
    }

    const update = () => setRemaining(getRemaining(closesAt));
    const interval = window.setInterval(update, 1000);
    return () => window.clearInterval(interval);
  }, [closesAt]);

  return (
    <div className="countdown-card">
      <CalendarDays size={18} />
      <div>
        <small>{remaining.closed ? "Votação encerrada" : "A votação encerra em"}</small>
        <strong>
          {remaining.days}d {remaining.hours}h {remaining.minutes}m {remaining.seconds}s
        </strong>
      </div>
    </div>
  );
}
