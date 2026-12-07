"use client";

import { useEffect, useState } from "react";

/**
 * Sends the picture of the board. A phone opens its share window with the picture, and the user picks WhatsApp there.
 * A device that cannot share a file saves the picture. The picture goes with no text, because WhatsApp on an iPhone drops the text of a shared picture.
 */
export function PictureButton({ href, name }: { href: string; name: string }) {
  const [file, setFile] = useState<File | null>(null);
  // The picture must be ready before the press. A browser lets a page share only at the moment of a press.
  useEffect(() => {
    let current = true;
    fetch(href)
      .then((response) => (response.ok ? response.blob() : Promise.reject(new Error(`The picture ${href} gave status ${response.status}.`))))
      .then((blob) => { if (current) setFile(new File([blob], name, { type: "image/png" })); })
      // With no picture, the button stays a link that saves the picture.
      .catch(console.error);
    return () => { current = false; };
  }, [href, name]);
  const share = file && typeof navigator.canShare === "function" && navigator.canShare({ files: [file] }) ? { files: [file] } : null;

  return (
    <a className="btn mid" href={href} download={name}
      onClick={(e) => {
        if (!share) return;
        e.preventDefault();
        navigator.share(share).catch((error: Error) => {
          // The user closed the share window.
          if (error.name === "AbortError") return;
          // The device refused. The button becomes a link that saves the picture.
          console.error(error);
          setFile(null);
        });
      }}>{share ? "Send the picture" : "Save the picture only"}</a>
  );
}
