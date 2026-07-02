"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";

type Dept = { id: number; name: string; code: string };

export default function OrgPage() {
  const [depts, setDepts] = useState<Dept[]>([]);
  useEffect(() => { api.listDepartments().then(setDepts).catch(() => {}); }, []);
  return (
    <main className="mx-auto mt-12 max-w-2xl">
      <h1 className="text-xl font-semibold">Departments</h1>
      <ul className="mt-4 divide-y">
        {depts.map((d) => (
          <li key={d.id} className="py-2">{d.code} — {d.name}</li>
        ))}
      </ul>
    </main>
  );
}
