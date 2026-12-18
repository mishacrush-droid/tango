"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

export function DevPreviewBridge() {
  const pathname = usePathname();
  const [pickerActive, setPickerActive] = useState(false);

  useEffect(() => {
    if (typeof window === "undefined" || window.parent === window) return;
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return;

    const notifyRoute = () => {
      window.parent.postMessage(
        {
          type: "tango-preview:route",
          path: `${window.location.pathname}${window.location.search}`,
          title: document.title,
        },
        "*"
      );
    };
    notifyRoute();
    const timer = window.setTimeout(notifyRoute, 250);
    return () => window.clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    if (typeof window === "undefined" || window.parent === window) return;
    const host = window.location.hostname;
    if (host !== "localhost" && host !== "127.0.0.1") return;

    const onMessage = (event: MessageEvent) => {
      const data = event.data as { type?: string; active?: boolean; path?: string } | null;
      if (!data || typeof data !== "object") return;
      if (data.type === "tango-preview:set-picker") {
        setPickerActive(Boolean(data.active));
      } else if (data.type === "tango-preview:navigate" && typeof data.path === "string") {
        window.location.assign(data.path);
      } else if (data.type === "tango-preview:reload") {
        window.location.reload();
      }
    };

    const onMouseUp = () => {
      const sel = window.getSelection()?.toString().trim() ?? "";
      if (sel.length >= 3) {
        window.parent.postMessage(
          {
            type: "tango-preview:text-selected",
            text: sel.slice(0, 320),
            path: `${window.location.pathname}${window.location.search}`,
          },
          "*"
        );
      }
    };

    window.addEventListener("message", onMessage);
    document.addEventListener("mouseup", onMouseUp);
    return () => {
      window.removeEventListener("message", onMessage);
      document.removeEventListener("mouseup", onMouseUp);
    };
  }, []);

  useEffect(() => {
    if (!pickerActive || typeof window === "undefined") return;

    const overlay = document.createElement("div");
    overlay.style.position = "fixed";
    overlay.style.pointerEvents = "none";
    overlay.style.zIndex = "2147483647";
    overlay.style.border = "2px solid #FF5436";
    overlay.style.background = "rgba(255, 84, 54, 0.10)";
    overlay.style.borderRadius = "8px";
    overlay.style.transition = "all 60ms ease-out";
    overlay.style.display = "none";
    document.body.appendChild(overlay);

    const onMove = (e: MouseEvent) => {
      const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
      if (!el || el === document.body || el === document.documentElement) {
        overlay.style.display = "none";
        return;
      }
      const rect = el.getBoundingClientRect();
      overlay.style.display = "block";
      overlay.style.top = `${rect.top}px`;
      overlay.style.left = `${rect.left}px`;
      overlay.style.width = `${rect.width}px`;
      overlay.style.height = `${rect.height}px`;
    };

    const onClick = (e: MouseEvent) => {
      e.preventDefault();
      e.stopPropagation();
      const el = e.target as HTMLElement | null;
      if (el) {
        const nearestTestId =
          el.closest("[data-testid]")?.getAttribute("data-testid") ?? null;
        const nearestHeading =
          el.closest("h1,h2,h3,button,a,section") ?? el;
        const snippet = (el.innerText || nearestHeading.textContent || "")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 180);
        window.parent.postMessage(
          {
            type: "tango-preview:element-picked",
            tag: el.tagName.toLowerCase(),
            testId: nearestTestId,
            id: el.id || null,
            text: snippet,
            path: `${window.location.pathname}${window.location.search}`,
          },
          "*"
        );
      }
      setPickerActive(false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setPickerActive(false);
        window.parent.postMessage({ type: "tango-preview:picker-cancelled" }, "*");
      }
    };

    document.addEventListener("mousemove", onMove, true);
    document.addEventListener("click", onClick, true);
    document.addEventListener("keydown", onKeyDown, true);
    document.body.style.cursor = "crosshair";

    return () => {
      document.removeEventListener("mousemove", onMove, true);
      document.removeEventListener("click", onClick, true);
      document.removeEventListener("keydown", onKeyDown, true);
      document.body.style.cursor = "";
      overlay.remove();
    };
  }, [pickerActive]);

  return null;
}
