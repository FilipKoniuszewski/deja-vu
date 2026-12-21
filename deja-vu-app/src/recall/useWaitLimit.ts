import { useEffect, useState } from "react";

// Only guard local comparison. Once writing starts, the request owns its timeout.
export function useWaitLimit(comparing: boolean, checkIn: number) {
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    setExpired(false);
    if (!comparing) return;
    const timer = setTimeout(() => setExpired(true), 45000);
    return () => clearTimeout(timer);
  }, [comparing, checkIn]);
  return comparing && expired;
}
