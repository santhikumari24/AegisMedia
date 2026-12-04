import React, { useEffect, useState } from "react";
import { ImageOff } from "lucide-react";
import { fetchAuthenticatedBlob } from "../../api/client";

export default function AuthenticatedImage({ src, alt, className = "" }) {
  const [objectUrl, setObjectUrl] = useState(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    let active = true;
    let localUrl = null;
    setError(false);
    setObjectUrl(null);

    if (!src) return;
    fetchAuthenticatedBlob(src)
      .then((blob) => {
        if (!active) return;
        localUrl = URL.createObjectURL(blob);
        setObjectUrl(localUrl);
      })
      .catch(() => {
        if (active) setError(true);
      });

    return () => {
      active = false;
      if (localUrl) URL.revokeObjectURL(localUrl);
    };
  }, [src]);

  if (error) {
    return (
      <div className={`flex flex-col items-center justify-center bg-navy-950 text-slate-500 ${className}`}>
        <ImageOff className="w-6 h-6 mb-1" />
        <span className="text-xs">Preview unavailable</span>
      </div>
    );
  }

  if (!objectUrl) {
    return <div className={`animate-pulse bg-navy-800/70 ${className}`} />;
  }

  return <img src={objectUrl} alt={alt} className={className} />;
}
