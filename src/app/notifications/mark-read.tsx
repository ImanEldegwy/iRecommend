"use client";

import { useEffect } from "react";
import { markNotificationsRead } from "./actions";

/** Marks everything read once the list is on screen, so the badge in the top bar goes away. */
export function MarkRead({ unread }: { unread: number }) {
  useEffect(() => {
    if (unread > 0) void markNotificationsRead();
  }, [unread]);
  return null;
}
