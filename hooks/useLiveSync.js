"use client";

import { useCallback, useEffect, useRef } from "react";

export default function useLiveSync(url, onData, onError, { intervalMs = 3000, enabled = true } = {}) {
  const dataCallback = useRef(onData);
  const errorCallback = useRef(onError);
  const refreshCallback = useRef(() => {});

  useEffect(() => {
    dataCallback.current = onData;
    errorCallback.current = onError;
  }, [onData, onError]);

  useEffect(() => {
    if (!url || !enabled) {
      refreshCallback.current = () => {};
      return undefined;
    }

    let active = true;
    let intervalId;
    let controller;
    let requestInFlight = false;
    let etag = "";
    let lastPayload = "";

    const poll = async () => {
      if (!active || requestInFlight || document.visibilityState === "hidden") return;

      requestInFlight = true;
      controller = new AbortController();
      try {
        const headers = { "Cache-Control": "no-store" };
        if (etag) headers["If-None-Match"] = etag;
        const response = await fetch(url, {
          signal: controller.signal,
          cache: "no-store",
          headers,
        });
        if (response.status === 304) return;
        if (!response.ok) {
          throw new Error(`Live sync failed with HTTP ${response.status}.`);
        }

        const responseEtag = response.headers.get("ETag");
        if (responseEtag && responseEtag === etag) return;

        const data = await response.json();
        if (responseEtag) etag = responseEtag;
        const serialized = responseEtag ? "" : JSON.stringify(data);
        if (!responseEtag && serialized === lastPayload) return;
        if (!responseEtag) lastPayload = serialized;
        if (active) dataCallback.current?.(data);
      } catch (error) {
        if (active && error.name !== "AbortError") {
          errorCallback.current?.(error);
        }
      } finally {
        requestInFlight = false;
      }
    };

    refreshCallback.current = () => { void poll(); };
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        poll();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    poll();
    intervalId = window.setInterval(poll, intervalMs);

    return () => {
      active = false;
      refreshCallback.current = () => {};
      window.clearInterval(intervalId);
      controller?.abort();
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [url, enabled, intervalMs]);

  return useCallback(() => refreshCallback.current(), []);
}
