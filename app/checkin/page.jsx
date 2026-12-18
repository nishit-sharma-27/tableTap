"use client";
import dynamic from "next/dynamic";

const Screen = dynamic(() => import("../../components/CheckInScreen"), { ssr: false });

export default function Page() {
  return <Screen />;
}
