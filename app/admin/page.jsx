"use client";
import dynamic from "next/dynamic";

const Screen = dynamic(() => import("../../components/AdminPanel"), { ssr: false });

export default function Page() {
  return <Screen />;
}
