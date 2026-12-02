"use client";

import { use } from "react";
import { RegulationAttainmentSuite } from "@/components/RegulationAttainmentSuite";

export default function PoAttainmentPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <RegulationAttainmentSuite initialRegId={Number(id)} />;
}
