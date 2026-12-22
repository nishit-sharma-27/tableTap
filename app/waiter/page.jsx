"use client";
import dynamic from "next/dynamic";

const Screen = dynamic(() => import("../../components/WaiterApp"), { ssr: false });

export default function WaiterPage() {
  return <Screen />;
}
