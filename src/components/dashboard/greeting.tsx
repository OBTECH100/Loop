"use client";

import { useEffect, useState } from "react";

/** Greets by the visitor's own local time of day (the server does not know their time zone). */
export function Greeting({ name }: { name: string }) {
  const [part, setPart] = useState("Welcome");
  useEffect(() => {
    const h = new Date().getHours();
    setPart(h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening");
  }, []);
  const first = name.trim().split(/\s+/)[0] ?? name;
  return (
    <h1 className="text-2xl font-semibold tracking-tight text-ink">
      {part}, {first}
    </h1>
  );
}
