"use client";
import dynamic from "next/dynamic";

const Screen = dynamic(() => import("../../components/OrderApp"), { ssr: false });

export default function Page() {
  return <Screen />;
}
